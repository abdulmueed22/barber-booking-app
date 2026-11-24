# Phase 09 — Admin panel — Specification

| Field | Value |
|---|---|
| Phase | 09 — Admin panel (BUILDPLAN) |
| Status | Implemented |
| Milestone | **M3** — feature-complete without AI (reviews, notifications, admin) |
| Author | Claude (phase-spec skill) |
| Created | 2026-11-24 |
| Approved | 2026-11-24 (human, in chat; §6 answers as proposed) |
| Base commit | `3caa238` |

> **Written early, on purpose.** This spec was written while Phase 8 was still being built (human request,
> 2026-11-24). The pipeline gate still applies: `/build-phase 9` starts only once Phase 8 is `Reviewed`. Task 9.2
> calls Phase 8's `ShopEvents`. If the Phase 8 build or review changes that contract, update §4 (9.2) before building.

## 1. Goal

Admins get their own area at `/admin`. They can see platform health at a glance, approve, reject, suspend and
reactivate shops (the barber is told each time), deactivate and reactivate users, hide abusive reviews and gallery
photos, browse every booking, manage the category and city lists the search filters use, and read an audit trail. Every
admin change writes one `admin_logs` row in the same transaction as the change. When this phase passes review the
product is feature-complete without AI (**M3**).

## 2. Scope

| Task | Title | Pri | Needs | In scope? |
|---|---|---|---|---|
| 9.1 | Admin layout (sidebar) + `admin_logs` helper | P1 | 2.4 ✅ | ✅ |
| 9.2 | `/admin/shops` tabs + `/admin/shops/[id]`: approve, reject with reason, suspend, reactivate | P1 | 9.1, 8.2 (Phase 8) | ✅ (8.2 must be ✅ and Phase 8 `Reviewed` before the build) |
| 9.3 | `/admin/users`: search, role filter, deactivate/reactivate | P1 | 9.1 | ✅ |
| 9.4 | `/admin/reviews`: reported reviews and photos; hide/keep | P1 | 7.4 ✅, 9.1 | ✅ (also closes the 7.4 *Done when* "appears in admin moderation queue") |
| 9.5 | `/admin` dashboard: totals, bookings-over-time chart, top shops | P1 | 9.1 | ✅ |
| 9.6 | `/admin/bookings` with filters | P2 | 9.1 | ✅ |
| 9.7 | `/admin/categories` (categories + cities) | P2 | 9.1 | ✅ |
| 9.8 | `/admin/logs` activity log viewer | P2 | 9.1 | ✅ |

No task is deferred.

**Out of scope for this phase:**
- `/admin/chatbot` and chat logs (FR-ADM-07): Phase 10 (10.4, 10.8). The sidebar link is added then
- Indexing a shop for the chatbot when it is approved, and removing its chunks when it is suspended or its owner is
  deactivated: Phase 10 (10.3) hooks into `ShopEvents` and the services in this phase. 9.2 only leaves the seam
- Creating admins or changing a user's role from the UI (SRS: admins are made by the seed or another admin). §6 Q6
- Admin edits of shop content (name, services, hours). Admins moderate by status and by hiding content; barbers edit
- Admin cancelling of bookings, and auto-cancelling bookings on suspension or deactivation. §6 Q3
- A "report photo" button for customers. §6 Q4
- Shop "documents" (SRS page list mentions them; there is no such table). §6 Q8
- Bulk actions (the UX guidance suggests them; volumes are small in v1)

## 3. Prerequisites

- ✅ before the build: 2.4 (proxy guards `/admin/*` for role `admin`), 7.1–7.4 (`recalcShopRating`, `lockShop`,
  `listReportedReviews`), **8.1–8.3** (`ShopEvents` with real emails and notification rows, `NOTIFICATION_TYPES`)
- Accounts or keys: none new. Emails go through the Phase 8 `EMAIL_PROVIDER` (`console` is fine locally)
- New dependency: `recharts` (MIT, free) through `npx shadcn@latest add chart` (adds `components/ui/chart.tsx`)
- New environment variables: none
- Seed account `admin@demo.com` (exists since 1.4)

## 4. Task specifications

### Shared contracts (used by several tasks)

**Router.** `apps/api/src/modules/admin/routes.ts` exports `adminRoutes(deps)`, mounted in `app.ts` as
`v1.use('/admin', adminRoutes({ shopEvents: deps.shopEvents, now: deps.now }))`. The router applies
`authenticate, authorize('admin'), noStore` once, so **every** `/api/v1/admin/*` route answers 401 without a session and
403 `FORBIDDEN` to customers and barbers. Sub-routers live in `modules/admin/<area>/{routes,controller,service,repository}.ts`
for `shops`, `users`, `moderation`, `stats`, `bookings`, `catalog`, `logs`. Layers stay
`routes → controller → service → repository`.

**Audit helper (9.1).** `apps/api/src/modules/admin/audit.ts`:

```ts
export async function logAdminAction(tx: DbTx, entry: {
  adminId: string; action: AdminAction; targetType: AdminTargetType; targetId: string | null;
  label: string;                       // snapshot shown in the log (shop name, user email…), max 200 chars
  details?: Record<string, unknown>;   // reason, from/to status, counts. Never passwords, tokens or emails of non-targets
}): Promise<void>
```

It inserts into `admin_logs` with `details = { label, ...details }`. It takes a **transaction**, never the pool, so a
log row exists if and only if the change committed. Every admin service mutation calls it inside its own transaction.

**Shared constants** (`packages/shared/src/admin/`, exported from the package index):
- `ADMIN_ACTIONS = ['shop.approve','shop.reject','shop.suspend','shop.reactivate','user.deactivate','user.reactivate',
  'review.hide','review.unhide','review.keep','photo.hide','photo.unhide','category.create','category.update',
  'city.create','city.update'] as const`, with `AdminAction` and `ADMIN_ACTION_LABELS` (e.g. "Approved shop")
- `ADMIN_TARGET_TYPES = ['shop','user','review','photo','category','city'] as const`
- `adminReasonSchema = z.string().trim().min(10).max(500)` (shop reject/suspend), `shortReasonSchema` 3–500 (user, review)
- Query schemas and response types per task below (`AdminShopListItem`, `AdminUserListItem`, `AdminStats`, …)

**Guarded writes.** Every status change is one `UPDATE … WHERE id = :id AND <from-state> RETURNING …`. Zero rows → re-read
and answer 404 if missing, else 409 with `details: { current: <state> }`. A parallel second admin or tab never
overwrites a newer change.

**Platform time zone.** Dashboard, bookings filters and the log viewer use `PLATFORM_TIMEZONE = 'Asia/Karachi'`
(new constant in `packages/shared/src/time`), because they span many shops. Times in rows are shown in each shop's own
time zone where a shop exists (bookings), else the platform zone.

**Text search.** `q` filters use `ILIKE` with `%`, `_` and `\` escaped, trimmed, 1–100 chars.

**Migration `0007_admin.sql`** (drizzle-kit generated from schema changes, number after Phase 8's `0006_reminder_due_index`):
1. New table `cities` (9.7): `id uuid pk`, `name varchar(80) not null`, `slug varchar(90) not null unique`,
   `is_active boolean not null default true`, `sort_order integer not null default 0`, timestamps; unique index
   `cities_name_lower_unique` on `lower(name)`. Back-fill: one row per distinct `initcap(trim(city))` of existing shops
   (`INSERT … SELECT DISTINCT … ON CONFLICT DO NOTHING`)
2. `reviews.moderated_at timestamptz null` (9.4): when an admin last kept or hid the review
3. Index `bookings_starts_at_idx` on `bookings(starts_at)` (9.5, 9.6: platform-wide date filters; the existing indexes
   all lead with `shop_id` or `customer_id`)
4. Index `admin_logs_target_idx` on `admin_logs(target_type, target_id, created_at)` (shop and user history)

Drizzle schema: `cities` in `db/schema/catalog.ts`, `moderatedAt` in `reviews.ts`, the indexes in their tables. CI's
drift check must stay green.

---

### Task 9.1 — Admin layout + `admin_logs` helper

**Requirements:** BUILDPLAN 9.1 · FR-ADM-08 (writing side) · ARCHITECTURE §4, §6, §12

**What to build:** the audit helper and constants above, the admin router skeleton, and the `/admin` sidebar shell
that every admin page uses.

**Files to create or change:**
- `apps/api/src/modules/admin/{routes.ts,audit.ts,audit.db.test.ts,admin-roles.db.test.ts}`
- `apps/api/src/app.ts` (mount `/admin`)
- `packages/shared/src/admin/{actions.ts,schemas.ts,types.ts,index.ts}`, `packages/shared/src/time` (`PLATFORM_TIMEZONE`)
- `apps/web/src/app/admin/layout.tsx` (server, `robots: noindex`, renders `<AdminShell>`); delete the placeholder
  content of `apps/web/src/app/admin/page.tsx` (replaced by 9.5)
- `apps/web/src/components/admin/{admin-shell.tsx,admin-sidebar.tsx,admin-sidebar.test.tsx,admin-page-header.tsx,
  data-table.tsx,data-table-pagination.tsx,status-badge.tsx,confirm-action-dialog.tsx,confirm-action-dialog.test.tsx}`
- `apps/web/src/lib/queries/admin.ts` (all admin TanStack Query hooks; query keys under `['admin', …]`)

**Database:** `admin_logs` exists since Phase 1. Index from migration 0007 (item 4).

**API contract:** no own routes. The router middleware is tested through the routes of 9.2–9.8.

**Business rules:**
1. Every admin mutation (PATCH/POST under `/admin`) writes exactly one `admin_logs` row in its transaction. A failed
   mutation (4xx/5xx) writes none
2. `adminId` comes from `req.user.id`, never from the body
3. `details` keeps a `label` snapshot so the log stays readable after a rename

**UI:**
- `AdminShell` (client, same pattern as `BarberShell`): shadcn `SidebarProvider` + `AdminSidebar` + `SidebarInset`,
  `MobileTopBar` with a menu button (`aria-label="Open menu"`) below `lg`, main content `max-w-7xl` with `p-4 md:p-6`
- `AdminSidebar` nav (`ADMIN_NAV`, lucide icons): Dashboard `/admin` (LayoutDashboard), Shops `/admin/shops` (Store,
  with a pending-count `Badge` from `useAdminShopCounts`), Users `/admin/users` (Users), Bookings `/admin/bookings`
  (ClipboardList), Moderation `/admin/reviews` (ShieldAlert), Categories & cities `/admin/categories` (Tags),
  Activity log `/admin/logs` (History). Footer: signed-in admin name and Log out. Active item uses `text-brand` and
  `aria-current="page"`. Sidebar background `bg-primary`, text `text-primary-foreground` (tokens only)
- `AdminPageHeader`: Playfair `h1`, optional description and actions slot
- `DataTable`: shadcn `Table` from `md` up, wrapped in `overflow-x-auto`; below `md` each row renders as a card
  (`rounded-xl shadow-sm`), so there is no page-level horizontal scroll at 360 px. Props: columns, rows, `isLoading`
  (5 skeleton rows), `emptyState` (icon + title + hint), `error` (Alert + Retry button). Row actions are real
  `<button>`s or links, at least 44 px tall
- `DataTablePagination`: Previous / Next, "Page x of y · n results", synced to `?page=` in the URL
- `StatusBadge`: shop, user and booking statuses, always colour + text label (CLAUDE.md §5 status colours)
- `ConfirmActionDialog`: shadcn `AlertDialog`; title, body, optional required reason `Textarea` with a live character
  counter and inline error; destructive actions use `variant="destructive"`; the confirm button shows a spinner and is
  disabled while pending; focus returns to the trigger on close; success → `sonner` toast, error → toast with the API
  message and the dialog stays open
- All list filters live in the URL (`useSearchParams`), so views are shareable and the back button works

**Edge cases:** an admin whose session expires mid-action → the fetch wrapper refresh flow (Phase 2); a barber or
customer opening `/admin` → `/403` by `proxy.ts` (exists).

**Tests:**
- API `audit.db.test.ts`: `writes one row inside the transaction`, `rolled back transaction leaves no row`,
  `stores label in details`
- API `admin-roles.db.test.ts` (table-driven over **every** admin route of this phase):
  `401 without a session`, `403 FORBIDDEN for customer`, `403 FORBIDDEN for barber`, `responses send Cache-Control no-store`
- API `admin-audit-coverage.db.test.ts` (table-driven over every admin mutation): `successful mutation writes exactly
  one admin_logs row with the right action`, `rejected mutation (409/400) writes none`
- UI `admin-sidebar.test.tsx`: `marks the active item`, `shows the pending badge`; `confirm-action-dialog.test.tsx`:
  `requires the reason before confirming`, `keeps the dialog open on API error`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: every admin mutation writes a log row (coverage test above)
- [ ] `/admin/*` pages render inside the sidebar shell; works at 360, 768, 1024, 1440 px; light and dark
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 9.2 — Shop approval

**Requirements:** BUILDPLAN 9.2 · FR-ADM-02, FR-SHOP-03 (pending until approved), FR-NOTI-04 · ARCHITECTURE §5, §7

**What to build:** shop lists by status, a full shop review page, and the four status actions, each calling the
Phase 8 `ShopEvents` after commit.

**Files to create or change:**
- `apps/api/src/modules/admin/shops/{routes,controller,service,repository}.ts`, `admin-shops.db.test.ts`,
  `shop-status-rules.ts` + `shop-status-rules.test.ts` (pure transition table)
- `apps/api/src/modules/shops/events.ts`: add `suspended({ id, reason })` and `reactivated({ id })` to `ShopEvents`
  and `noopShopEvents` (§6 Q2); `modules/notifications/notifier.ts` + templates `shop-suspended`, `shop-reactivated`;
  `NOTIFICATION_TYPES` gains `shop_suspended`, `shop_reactivated` (link `/barber/shop`)
- `packages/shared/src/admin/schemas.ts` (`adminShopListQuerySchema`, `shopActionSchema`)
- `apps/web/src/app/admin/shops/page.tsx`, `apps/web/src/app/admin/shops/[id]/page.tsx`
- `apps/web/src/components/admin/shops/{shop-tabs.tsx,shop-table.tsx,shop-review.tsx,shop-actions.tsx,
  shop-history.tsx,shop-actions.test.tsx,shop-table.test.tsx}`

**Database:** none beyond 0007. Uses `shops.status`, `submitted_at`, `approved_at`, `reject_reason`.

**Status transitions** (`shop-status-rules.ts`, the only place they are defined):

| Action | From | To | Writes | Event after commit |
|---|---|---|---|---|
| approve | `pending` with `submitted_at` set | `approved` | `approved_at = now()`, `reject_reason = NULL` | `approved({ id })` |
| reject | `pending` with `submitted_at` set | `rejected` | `reject_reason = reason` | `rejected({ id, reason })` |
| suspend | `approved` | `suspended` | reason only in the log | `suspended({ id, reason })` |
| reactivate | `suspended` | `approved` | — | `reactivated({ id })` |

A rejected shop goes back to `pending` only when the barber resubmits (Phase 3 `POST /barber/shop/submit`, unchanged).

**API contract:** all admin only (customer/barber 403 `FORBIDDEN`, no session 401).

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `GET /api/v1/admin/shops` | admin | query `{ status: ShopStatus = 'pending', q?: string 1–100 (name, city, area, owner email), page, limit ≤ 50 = 20 }` | 200 `{ data: AdminShopListItem[], meta: { page, limit, total, counts: { pending, approved, rejected, suspended } } }` | 400 VALIDATION, 401, 403 |
| `GET /api/v1/admin/shops/:id` | admin | params `{ id: uuid }` | 200 `AdminShopDetail` | 400, 401, 403, 404 `SHOP_NOT_FOUND` |
| `POST /api/v1/admin/shops/:id/approve` | admin | none | 200 `AdminShopDetail` | 401, 403, 404, 409 `SHOP_NOT_SUBMITTED` (draft), 409 `INVALID_SHOP_STATUS` `{ current }` |
| `POST /api/v1/admin/shops/:id/reject` | admin | `{ reason: string 10–500 }` | 200 `AdminShopDetail` | 400 VALIDATION, 401, 403, 404, 409 as approve |
| `POST /api/v1/admin/shops/:id/suspend` | admin | `{ reason: string 10–500 }` | 200 `AdminShopDetail` | 400, 401, 403, 404, 409 `INVALID_SHOP_STATUS` |
| `POST /api/v1/admin/shops/:id/reactivate` | admin | none | 200 `AdminShopDetail` | 401, 403, 404, 409 `INVALID_SHOP_STATUS` |

`AdminShopListItem = { id, name, slug, city, area, status, ownerId, ownerName, ownerEmail, ownerActive, submittedAt,
approvedAt, avgRating, reviewCount, createdAt }`.

`AdminShopDetail = { …AdminShopListItem, description, phone, address, lat, lng, logoUrl, coverUrl, rejectReason,
timezone, autoConfirm, minNoticeMin, maxDaysAhead, owner: { id, name, email, phone, isActive, emailVerified, createdAt },
hours: ShopHour[7], services: (Service & { categoryName })[] (inactive included, flagged), staff: { id, name, isActive,
serviceCount }[], photos: { id, url, isHidden, sortOrder }[], bookingStats: { upcomingActive, completed, cancelled },
history: AdminLogEntry[] (last 20 for this shop, newest first) }`.

**Business rules:**
1. Lists: `pending` shows only submitted shops (`submitted_at IS NOT NULL`), oldest submission first (FIFO queue);
   other tabs newest `updated_at` first; tie-breaker `id`. Drafts are never listed but `GET /:id` can open one
2. `counts.pending` counts submitted pending shops only. The sidebar badge uses it
3. Each action runs in one transaction: guarded `UPDATE shops … WHERE id = :id AND status = :from [AND submitted_at IS NOT NULL]`
   → `logAdminAction` (`details: { from, to, reason? }`, `label: shop.name`) → commit → `emitShopSafely(...)`. A failed
   email never fails the request (Phase 8 contract)
4. Approval makes the shop public right away if its owner is active (Phase 4 visibility rule). Public pages may show
   it after their ~1 minute cache
5. Suspension hides the shop from search, profile and slots at once (visibility rule). Existing bookings are **not**
   cancelled (§6 Q3); the confirm dialog shows `bookingStats.upcomingActive`. The barber still sees the dashboard with
   the Phase 3 "suspended" banner and can manage existing bookings; new bookings are impossible because slots need a
   public shop
6. Shop actions do not depend on the owner's account status. When the owner is deactivated, the detail page shows an
   "Owner deactivated" warning and an approved shop stays hidden until the owner is reactivated

**UI:**
- `/admin/shops`: `AdminPageHeader` "Shops"; shadcn `Tabs` Pending · Approved · Rejected · Suspended with counts
  (`?status=`), search input (debounced 300 ms, `?q=`), `DataTable` columns: Shop (name + city/area), Owner (name,
  email), Submitted / Approved date, Rating (approved only), Status badge, "Review" link. Empty Pending tab: "No shops
  waiting for approval" with a check icon
- `/admin/shops/[id]` (client, `useAdminShop`): two columns from `lg` (details left `2fr`, sticky action card right
  `1fr`), one column below. Sections: cover + logo + name + status badge; About (description, phone, address, Leaflet
  `ShopMap` reuse with the pin, or "No map pin"); Owner card (email, phone, verified, active, joined; link to
  `/admin/users/[id]`); Hours (`HoursTable` reuse); Services table (inactive greyed with label); Staff; Photos grid
  (hidden ones marked "Hidden"); Booking stats; History (`ShopHistory`, action label, admin, time, reason)
- `ShopActions` shows only the actions allowed for the current status (pending: Approve, Reject; approved: Suspend;
  suspended: Reactivate; rejected: none, with the reject reason and "Waiting for the barber to resubmit").
  Approve and Reactivate: simple confirm. Reject and Suspend: `ConfirmActionDialog` with a required reason (10–500),
  hint "The barber sees this reason". Suspend body warns "N upcoming bookings stay active"
- After an action: invalidate `['admin','shops']`, toast "Shop approved — the owner was emailed"
- Loading skeleton matches the two-column layout; 404 → "Shop not found" with a link back to the list

**Edge cases:** two admins approve at once → one 200, one 409 `INVALID_SHOP_STATUS { current: 'approved' }` (UI
toasts and refetches); approving a draft → 409 `SHOP_NOT_SUBMITTED`; reject reason of whitespace → 400; shop with no
city or pin still approvable (detail shows "Missing"; §6 Q7).

**Tests:**
- Unit `shop-status-rules.test.ts`: every action × every status (allowed/denied), draft detection
- API `admin-shops.db.test.ts`: `lists submitted pending shops oldest first and hides drafts`, `counts per status`,
  `q matches owner email`, `detail includes owner, hours, services incl. inactive, history`, `approve sets approved_at
  and clears reject_reason`, `approved shop appears in GET /shops search`, `approve calls shopEvents.approved once
  after commit`, `reject requires 10+ char reason (400)`, `reject stores reason and calls shopEvents.rejected`,
  `suspend hides shop from public profile (404) and keeps bookings`, `reactivate makes it public again`,
  `approve a draft → 409 SHOP_NOT_SUBMITTED`, `approve an approved shop → 409 INVALID_SHOP_STATUS with current`,
  `parallel approve → one 200 one 409`, `failing shopEvents still returns 200`, `404 unknown id`, plus the 401/403
  rows in `admin-roles.db.test.ts`
- Notifier tests (extend Phase 8): `shop suspended emails the owner with the reason`, `shop reactivated emails the owner`,
  notification rows `shop_suspended`, `shop_reactivated`
- UI `shop-actions.test.tsx`: `pending shows approve and reject`, `reject needs a reason`, `suspended shows reactivate only`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: an approved shop appears in search; the barber gets an email (console provider log or
      memory sender in tests) and an in-app notification
- [ ] Reject, suspend and reactivate work with the rules above and are logged
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 9.3 — User management

**Requirements:** BUILDPLAN 9.3 · FR-ADM-03, FR-AUTH (deactivated users cannot log in) · ARCHITECTURE §6 · MEMORY
decision 2026-11-17 ("remove profiles" from `/admin`)

**What to build:** user list and detail, and deactivate/reactivate. "Remove" means **deactivate**: users own bookings
and reviews that must be kept (ARCHITECTURE §7: no hard deletes).

**Files to create or change:**
- `apps/api/src/modules/admin/users/{routes,controller,service,repository}.ts`, `admin-users.db.test.ts`
- `apps/web/src/app/admin/users/page.tsx`, `apps/web/src/app/admin/users/[id]/page.tsx`
- `apps/web/src/components/admin/users/{user-table.tsx,user-detail.tsx,user-status-action.tsx,user-status-action.test.tsx}`

**Database:** none. Uses `users.is_active`, `refresh_tokens` (via Phase 2 `revokeAllForUser`).

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `GET /api/v1/admin/users` | admin | query `{ q?: 1–100 (name or email), role?: UserRole, status?: 'active'\|'inactive', page, limit ≤ 50 = 20 }` | 200 `{ data: AdminUserListItem[], meta: { page, limit, total } }` | 400, 401, 403 |
| `GET /api/v1/admin/users/:id` | admin | params `{ id: uuid }` | 200 `AdminUserDetail` | 400, 401, 403, 404 `USER_NOT_FOUND` |
| `PATCH /api/v1/admin/users/:id` | admin | `{ isActive: boolean, reason?: string 3–500 }` (reason **required** when `isActive = false`) | 200 `AdminUserDetail` | 400 VALIDATION, 401, 403 `FORBIDDEN`, 404, 409 `CANNOT_CHANGE_SELF`, 409 `INVALID_USER_STATUS` `{ current }` |

`AdminUserListItem = { id, name, email, phone, role, isActive, emailVerified, createdAt, lastLoginAt, shop: { id, name,
status } | null }` (never `password_hash`; explicit select).
`AdminUserDetail = { …AdminUserListItem, stats: { bookingsTotal, bookingsUpcoming, reviews } (customers) |
{ shopBookingsUpcoming } (barbers), history: AdminLogEntry[] (last 20 targeting this user) }`.

**Business rules:**
1. Sort newest `created_at` first, tie-breaker `id`
2. An admin cannot change their own status (409 `CANNOT_CHANGE_SELF`), so at least one active admin always remains
   when the system has one. Deactivating **other** admins is allowed
3. Deactivate, in one transaction: guarded `UPDATE users SET is_active = false WHERE id = :id AND is_active` →
   `revokeAllForUser(tx, id)` → `logAdminAction('user.deactivate', { reason, role })`. Effects: login answers 403
   `ACCOUNT_DISABLED` (exists), `/auth/refresh` answers 401, the current access token keeps working for up to 15 min
   (accepted in Phase 2 §6 Q5); a barber's shop disappears from public pages (Phase 4 visibility rule); future
   bookings are **not** cancelled (§6 Q3), the dialog shows the counts
4. Reactivate: guarded `UPDATE … WHERE NOT is_active` → log. The user logs in again normally. A barber's approved shop
   becomes public again
5. No email to the user on (de)activation in v1 (§6 Q5)

**UI:**
- `/admin/users`: header "Users"; filters row: search input, Role `NativeSelect` (All, Customers, Barbers, Admins),
  Status segmented `ToggleGroup` (All, Active, Inactive), all in the URL. `DataTable`: User (avatar initials, name,
  email), Role badge, Shop (barbers: name + status badge, link to `/admin/shops/[id]`), Joined, Last login,
  Status (Active green / Inactive muted, with text), "View" link
- `/admin/users/[id]`: profile card, stats, history, and `UserStatusAction`: "Deactivate account"
  (destructive, required reason, body: "They are logged out everywhere and cannot log in. N upcoming bookings stay
  active.") or "Reactivate account". Hidden for the signed-in admin's own row with the note "You cannot deactivate
  your own account"
- Empty search: "No users match these filters" + Clear filters button

**Edge cases:** deactivate twice in parallel → one 200, one 409; `reason` missing on deactivate → 400 with a field
error; PATCH with `isActive: true` and a reason → accepted, the reason is stored in the log.

**Tests:**
- API `admin-users.db.test.ts`: `search by name and email (case-insensitive, % escaped)`, `filter by role and
  status`, `never returns password_hash`, `barber rows include their shop`, `deactivate sets is_active false and
  revokes refresh tokens`, **`deactivated user login → 403 ACCOUNT_DISABLED`**, `deactivated user refresh → 401`,
  `deactivated barber's shop → public profile 404`, `reactivate → login works`, `reason required to deactivate (400)`,
  `cannot change self → 409 CANNOT_CHANGE_SELF`, `already inactive → 409 INVALID_USER_STATUS`, `writes user.deactivate
  log with reason`, `404 unknown id`, plus 401/403 rows
- UI `user-status-action.test.tsx`: `requires reason`, `hidden for own account`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: test "deactivated login → 403" passes
- [ ] Deactivation logs the user out everywhere (refresh fails) and is logged
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 9.4 — Review and photo moderation

**Requirements:** BUILDPLAN 9.4, 7.4 (queue *Done when*) · FR-ADM-04, FR-REV-02, FR-REV-04 · ARCHITECTURE §8 (review
rules: hide must call `recalcShopRating` under `lockShop`)

**What to build:** a moderation page with two tabs: reported reviews (hide or keep) and gallery photos (hide or
unhide), plus a hidden-reviews view so a hide can be undone.

**Files to create or change:**
- `apps/api/src/modules/admin/moderation/{routes,controller,service,repository}.ts`, `admin-moderation.db.test.ts`
- `apps/api/src/modules/reviews/report-repository.ts`: `listReportedReviews` moves to the new queue condition (below)
  and gains the joined fields; the Phase 7 test is updated
- `apps/api/src/db/schema/reviews.ts` (`moderatedAt`)
- `apps/web/src/app/admin/reviews/page.tsx`
- `apps/web/src/components/admin/moderation/{moderation-tabs.tsx,reported-review-card.tsx,photo-moderation-grid.tsx,
  reported-review-card.test.tsx,photo-moderation-grid.test.tsx}`
- `apps/web/src/components/barber/photo-manager.tsx`: hidden photos show a "Hidden by admin" badge (barber can still
  delete them; they still count toward the 10-photo limit)

**Database:** `reviews.moderated_at` (migration 0007).

**Queue condition (replaces Phase 7's):** a review is in the **reported** queue when `NOT is_hidden` and it has at least
one report newer than its last moderation:
`EXISTS (SELECT 1 FROM review_reports rr WHERE rr.review_id = r.id AND rr.created_at > COALESCE(r.moderated_at, '-infinity'))`.
"Keep" therefore clears the review from the queue without losing `report_count`; a new report brings it back. Order:
new-report count DESC, newest report DESC, `id`.

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `GET /api/v1/admin/reviews` | admin | query `{ view: 'reported'\|'hidden' = 'reported', page, limit ≤ 50 = 20 }` | 200 `{ data: AdminReviewItem[], meta: { page, limit, total } }` | 400, 401, 403 |
| `PATCH /api/v1/admin/reviews/:id` | admin | `{ action: 'hide'\|'unhide'\|'keep', reason?: string 3–500 }` (reason required for `hide`) | 200 `AdminReviewItem` | 400, 401, 403, 404 `REVIEW_NOT_FOUND`, 409 `INVALID_REVIEW_STATE` `{ current: 'hidden'\|'visible' }` |
| `GET /api/v1/admin/photos` | admin | query `{ view: 'visible'\|'hidden' = 'visible', shopId?: uuid, page, limit ≤ 50 = 24 }` | 200 `{ data: AdminPhotoItem[], meta }` newest upload first | 400, 401, 403 |
| `PATCH /api/v1/admin/photos/:id` | admin | `{ action: 'hide'\|'unhide', reason?: string 3–500 }` | 200 `AdminPhotoItem` | 400, 401, 403, 404 `PHOTO_NOT_FOUND`, 409 `INVALID_PHOTO_STATE` |

`AdminReviewItem = { id, rating, comment, barberReply, isHidden, reportCount, newReportCount, moderatedAt, createdAt,
shop: { id, name, slug }, author: { id, name }, reports: { reason, createdAt }[] (newest 5) }`. Reporter identities
stay private (Phase 7 rule).
`AdminPhotoItem = { id, url, isHidden, createdAt, shop: { id, name, slug, status } }`.

**Business rules:**
1. **hide** (visible → hidden), one transaction: `lockShop(tx, shopId)` → guarded `UPDATE reviews SET is_hidden = true,
   moderated_at = now() WHERE id = :id AND NOT is_hidden` → `recalcShopRating(tx, shopId)` → log `review.hide`
   (`label: '<shop> · <rating>★ by <author>'`, `details: { reason }`). The review disappears from the public shop page
   and from `GET /shops/:id/reviews`; `avg_rating` and `review_count` change in the same commit
2. **unhide** (hidden → visible): same steps with `is_hidden = false`, `moderated_at = now()`, recalc, log
3. **keep** (visible only): `UPDATE … SET moderated_at = now() WHERE id = :id AND NOT is_hidden`, no rating change,
   log `review.keep`. Hidden → 409 `INVALID_REVIEW_STATE`
4. The author still sees a hidden review in `/account/reviews` marked hidden and cannot edit it (Phase 7 behaviour,
   unchanged). No email on hide in v1
5. Photos: guarded `UPDATE shop_photos SET is_hidden = … WHERE id = :id AND is_hidden = :from` → log. The public
   gallery already filters `is_hidden` (Phase 4). Logo and cover are not moderated here (§6 Q4); a shop with an
   abusive logo is suspended instead
6. There is no photo report button in v1 (§6 Q4). The photos tab is a review stream of all gallery uploads, newest
   first, filterable by shop

**UI:**
- `/admin/reviews`: header "Moderation"; `Tabs` Reviews · Photos (`?tab=`). Reviews tab has a secondary toggle
  Reported · Hidden (`?view=`)
- `ReportedReviewCard` (one per review, stacked list, not a table, so long comments read well): shop link, stars
  (`ReviewStars` reuse, with sr-only "n out of 5"), author name, date, full comment, barber reply if any, report
  count chip "3 reports (2 new)" and the newest reasons in a `Collapsible` list. Actions: **Keep** (secondary button,
  no reason) and **Hide** (destructive, `ConfirmActionDialog` with required reason, body "The review is removed from
  the shop page and the rating is recalculated"). Hidden view: **Unhide** instead
- `PhotoModerationGrid`: responsive grid (2 cols at 360 px, 3 at 768, 4–5 at 1024+), `next/image` with the Cloudinary
  loader and `alt="Gallery photo of <shop>"`, shop name under each, Hide / Unhide button per photo (44 px), hidden
  photos dimmed with a "Hidden" label (not colour only). Shop filter: a search combobox backed by
  `GET /admin/shops?status=approved&q=`; "All shops" default
- Empty states: "No reported reviews. Nice and quiet." / "No photos uploaded yet"

**Edge cases:** hide a review whose shop is suspended → allowed (rating recalculated anyway); keep then a new report →
back in queue; two admins hide at once → one 200, one 409; hiding the only review → `avg_rating 0`, `review_count 0`.

**Tests:**
- API `admin-moderation.db.test.ts`: `reported queue lists reported visible reviews, most new reports first`
  (closes 7.4), `keep removes from queue and keeps report_count`, `a report after keep brings it back`,
  **`hide removes review from public list and recalculates avg_rating and review_count`**, `unhide restores rating`,
  `hide needs a reason (400)`, `keep a hidden review → 409`, `hide twice → 409 INVALID_REVIEW_STATE`, `reporter
  identities are not returned`, `photos list newest first and filters by shop`, `hide photo removes it from public
  profile`, `unhide photo`, `writes review.hide / photo.hide logs`, 404s, plus 401/403 rows
- Phase 7 `report-review.db.test.ts` moderation-query case updated to the new condition
- UI `reported-review-card.test.tsx`: `hide asks for a reason`, `shows new report count`;
  `photo-moderation-grid.test.tsx`: `hidden photo has a text label`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: hidden reviews vanish publicly and the rating recalculates
- [ ] 7.4 *Done when*: a reported review appears in the admin moderation queue
- [ ] Gallery photos can be hidden and unhidden; the barber sees which are hidden
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 9.5 — Admin dashboard

**Requirements:** BUILDPLAN 9.5 · FR-ADM-01 · ARCHITECTURE §12

**What to build:** `GET /admin/stats` and the `/admin` home page with stat cards, a bookings-over-time line chart and
a top shops list.

**Files to create or change:**
- `apps/api/src/modules/admin/stats/{routes,controller,service,repository}.ts`, `admin-stats.db.test.ts`
- `apps/web/src/components/ui/chart.tsx` (shadcn CLI), `apps/web/package.json` (`recharts`)
- `apps/web/src/app/admin/page.tsx`
- `apps/web/src/components/admin/dashboard/{stat-cards.tsx,bookings-chart.tsx,bookings-chart-table.tsx,top-shops.tsx,
  dashboard.test.tsx}`

**Database:** index `bookings_starts_at_idx` (0007).

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `GET /api/v1/admin/stats` | admin | query `{ range: '30d'\|'90d'\|'12m' = '30d' }` | 200 `AdminStats` | 400, 401, 403 |

```ts
AdminStats = {
  users:    { total, customers, barbers, admins, inactive, newThisMonth },
  shops:    { pending /* submitted only */, approved, rejected, suspended, drafts },
  bookings: { today, thisMonth, upcoming },
  series:   { bucket: 'day' | 'month', points: { date: 'YYYY-MM-DD' | 'YYYY-MM', bookings: number, cancelled: number }[] },
  topShops: { id, name, slug, city, avgRating, reviewCount, bookingsThisMonth }[]   // max 5
  generatedAt: string
}
```

**Business rules (exact definitions, so "numbers match DB" is testable):**
1. Day and month boundaries are `PLATFORM_TIMEZONE` (`Asia/Karachi`), computed in SQL with `AT TIME ZONE`
2. `bookings.today` / `thisMonth`: bookings whose `starts_at` falls in today / this calendar month, status **not**
   `cancelled` (walk-ins included). `upcoming`: `starts_at > now()` and status `pending` or `confirmed`
3. `series`: `30d` = 30 daily points ending today, `90d` = 90 daily points, `12m` = 12 monthly points ending this
   month. `bookings` = non-cancelled bookings by `starts_at`; `cancelled` = cancelled ones. Buckets with no bookings
   are 0 (`generate_series` left join)
4. `users.newThisMonth`: `created_at` in this month. `inactive`: `NOT is_active`
5. `topShops`: public shops (approved + active owner) with `review_count ≥ 1`, ordered `avg_rating DESC,
   review_count DESC, name, id`, limit 5; `bookingsThisMonth` as rule 2 per shop
6. At most 4 SQL round trips, run in parallel; the endpoint answers in under 300 ms on the seed DB (NFR-05 spirit)

**UI:**
- `/admin` (client, `useAdminStats(range)`): header "Dashboard" + "Updated <time>" + Refresh icon button
  (`aria-label`)
- `StatCards`: responsive grid (1 col at 360, 2 at 768, 4 at 1024+), cards `rounded-xl shadow-sm`: Users (total +
  "n new this month"), Shops (approved; sub-line "n pending · n suspended", pending links to `/admin/shops`),
  Bookings today, Bookings this month. Numbers in Inter `tabular-nums`, 28–32 px; lucide icon decorative
  (`aria-hidden`)
- `BookingsChart`: shadcn `ChartContainer` + Recharts `LineChart`, height 280 px (220 at 360 px), range
  `ToggleGroup` 30 days · 90 days · 12 months. Two series: Bookings (solid line, `--brand`) and Cancelled (dashed
  line, `--muted-foreground`), legend with labels, tooltip on hover and keyboard focus, x-axis dates in
  `DD MMM` / `MMM YYYY`. A `<figure>` with a `figcaption` trend summary ("1,204 bookings in the last 30 days, +12% vs
  the previous 30 days" — or just the total if no previous data). "Show as table" toggle renders
  `BookingsChartTable` (accessible fallback, from the ui-ux-pro-max chart guidance). Animations off under
  `prefers-reduced-motion`
- `TopShops`: ordered list with rank, name (link to admin shop page), city, `RatingStars`, review count, bookings this
  month. Empty: "No rated shops yet"
- Loading: skeleton cards + chart-sized skeleton. Error: Alert + Retry

**Edge cases:** empty DB → all zeros, chart flat, no crash; a booking at 23:30 Karachi time counts for that Karachi day
(not the UTC day); range switch keeps previous data visible while loading (`placeholderData`).

**Tests:**
- API `admin-stats.db.test.ts`: fixtures with known rows, then `user counts by role and inactive`, `shop counts by
  status with drafts separate`, `today and this month use Asia/Karachi boundaries (23:30 PKT case)`, `cancelled
  excluded from bookings and counted in cancelled`, `series has 30 / 90 / 12 points with zeros`, `top shops order and
  limit 5 excludes non-public shops`, `rejects range=7d (400)`, plus 401/403 rows
- UI `dashboard.test.tsx`: `renders stat numbers`, `toggles to table view`, `shows empty top shops message`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: numbers match the DB (fixture test above)
- [ ] Chart is readable in light and dark mode and has a table fallback
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 9.6 — Admin bookings (P2)

**Requirements:** BUILDPLAN 9.6 · FR-ADM-05

**What to build:** read-only paginated list of all bookings with filters.

**Files to create or change:**
- `apps/api/src/modules/admin/bookings/{routes,controller,service,repository}.ts`, `admin-bookings.db.test.ts`
- `apps/web/src/app/admin/bookings/page.tsx`
- `apps/web/src/components/admin/bookings/{booking-filters.tsx,booking-table.tsx,booking-detail-sheet.tsx,booking-table.test.tsx}`

**Database:** index `bookings_starts_at_idx` (0007).

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `GET /api/v1/admin/bookings` | admin | query `{ shopId?: uuid, status?: BookingStatus, from?: YYYY-MM-DD, to?: YYYY-MM-DD (to ≥ from, span ≤ 366 days), q?: 1–100 (customer name/email or walk-in name), page, limit ≤ 50 = 20 }` | 200 `{ data: AdminBookingItem[], meta: { page, limit, total } }` | 400 VALIDATION (incl. `to` before `from`), 401, 403 |

`AdminBookingItem = { id, startsAt, endsAt, status, totalPrice, isWalkIn, walkInName, note, cancelReason, cancelledBy,
createdAt, shop: { id, name, slug, timezone }, staff: { id, name }, customer: { id, name, email, phone } | null,
services: { name, price, durationMin }[] }`.

**Business rules:**
1. `from`/`to` are dates in `PLATFORM_TIMEZONE`, inclusive (`starts_at >= from 00:00` and `< to+1 00:00`)
2. Sort `starts_at DESC, id`. Services fetched in one extra query for the page (no N+1)
3. Read-only: no admin booking actions in v1 (§6 Q3)

**UI:**
- Filters bar (wraps on mobile; "Filters" `Sheet` below `md`): shop search combobox, Status select, From / To date
  inputs (`type="date"`), customer search; "Clear" button; all in the URL
- `DataTable`: When (shop-local `DD MMM YYYY, h:mm a` + shop tz hint if not Karachi), Shop, Customer (or "Walk-in:
  name"), Staff, Services (truncated), Total (PKR, `tabular-nums`), Status badge. Row click / "Details" button opens
  `BookingDetailSheet` (right sheet, full width on mobile) with all fields
- Empty: "No bookings match these filters"

**Tests:** API `admin-bookings.db.test.ts`: `filters by shop, status and date range (inclusive, Karachi days)`,
`q matches customer email and walk-in name`, `walk-ins have customer null`, `paginates with stable order`,
`to before from → 400`, `span over 366 days → 400`, plus 401/403 rows. UI `booking-table.test.tsx`: `renders walk-in
label`, `opens detail sheet`.

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: paginated
- [ ] Filters shop, status and date work and live in the URL
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 9.7 — Categories and cities (P2)

**Requirements:** BUILDPLAN 9.7 · FR-ADM-06 · Phase 1 §6 Q5 and Phase 4 §2 (cities left to 9.7)

**What to build:** admin CRUD (no hard delete) for service categories and a new `cities` table; search filters read
both lists.

**Files to create or change:**
- `apps/api/src/modules/admin/catalog/{routes,controller,service,repository}.ts`, `admin-catalog.db.test.ts`
- `apps/api/src/db/schema/catalog.ts` (`cities`), `apps/api/src/db/seed.ts` (seed cities: the seed shop cities plus
  Karachi, Lahore, Islamabad, Rawalpindi, Faisalabad)
- `apps/api/src/modules/cities/{routes,controller,repository}.ts` (public `GET /api/v1/cities`)
- `apps/api/src/modules/shops/public-repository.ts` (`listPublicCities` reads the `cities` table, below)
- `apps/api/src/modules/shops/slug.ts` reused for category and city slugs
- `apps/web/src/app/admin/categories/page.tsx`
- `apps/web/src/components/admin/catalog/{category-list.tsx,city-list.tsx,catalog-item-dialog.tsx,catalog.test.tsx}`
- `apps/web/src/components/barber/address-form.tsx`: city input gets a `<datalist>` of active cities (still free text, §6 Q1)

**Database:** `cities` (migration 0007). `categories` exists (`name`, `slug`, `sort_order`, `is_active`).

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `GET /api/v1/admin/categories` | admin | none | 200 `{ data: { id, name, slug, sortOrder, isActive, serviceCount }[] }` | 401, 403 |
| `POST /api/v1/admin/categories` | admin | `{ name: string 2–60, sortOrder?: int 0–999 = 0 }` | 201 category | 400, 401, 403, 409 `CATEGORY_EXISTS` |
| `PATCH /api/v1/admin/categories/:id` | admin | `{ name?, sortOrder?, isActive?: boolean }` (at least one) | 200 category | 400, 401, 403, 404 `CATEGORY_NOT_FOUND`, 409 `CATEGORY_EXISTS` |
| `GET /api/v1/admin/cities` | admin | none | 200 `{ data: { id, name, slug, sortOrder, isActive, shopCount }[] }` | 401, 403 |
| `POST /api/v1/admin/cities` | admin | `{ name: string 2–80, sortOrder?: int 0–999 = 0 }` | 201 city | 400, 401, 403, 409 `CITY_EXISTS` |
| `PATCH /api/v1/admin/cities/:id` | admin | `{ name?, sortOrder?, isActive? }` (at least one) | 200 city | 400, 401, 403, 404 `CITY_NOT_FOUND`, 409 `CITY_EXISTS` |
| `GET /api/v1/cities` | public | none | 200 `{ data: { id, name, slug }[] }` active only, `Cache-Control: public, max-age=300` | — |

**Business rules:**
1. Names are trimmed; uniqueness is case-insensitive (`lower(name)` index for cities, `categories_name_unique` +
   slug for categories) → 409 on clash (pre-check plus `23505` mapping)
2. No delete. Deactivating a category hides it from `GET /categories` (filters, home links, barber service form).
   Services keep their `category_id`; the barber service dialog shows a current inactive category as
   "<name> (retired)" so editing does not silently drop it
3. `GET /shops/cities` (Phase 4 filter list, response shape `CityOption { city, shopCount }` unchanged) now lists
   **active** `cities` rows that have at least one public shop, matched by `lower(trim(shops.city)) = lower(cities.name)`,
   ordered `sort_order, shopCount DESC, name`. A shop whose city is not in the table stays searchable by the `city`
   query text; the filter panel already keeps an unknown selected value (Phase 4)
4. Renaming a city also updates `shops.city` for every shop whose city matches the old name (case-insensitive) in the
   same transaction; the log `details` records `{ from, to, shopsUpdated }`. Renaming a category changes nothing else
   (services reference it by id)
5. Each create/update writes one log row (`category.create`, `category.update`, `city.create`, `city.update`)
6. Public category/city caches are short (5 min browser cache, Next.js `cacheLife('minutes')`); changes show within
   minutes

**UI:**
- `/admin/categories`: header "Categories & cities"; two cards side by side from `lg`, stacked below: Categories and
  Cities. Each is a list with name, slug (muted), count ("12 services" / "4 shops"), Active `Switch` (with label text
  "Active"/"Hidden"), Edit button opening `CatalogItemDialog` (name, sort order, inline errors from 409), and an
  "Add category" / "Add city" button. Sorted by sort order then name
- Rename dialog for a city with shops warns "This also renames the city on N shops"

**Edge cases:** create "lahore" when "Lahore" exists → 409; deactivate the city of the current search → the filter
keeps the value (Phase 4 behaviour); empty PATCH body → 400.

**Tests:** API `admin-catalog.db.test.ts`: `create category generates slug`, `duplicate name case-insensitive → 409`,
`deactivated category disappears from GET /categories`, `city list counts shops`, `GET /shops/cities lists only active
cities with public shops`, **`deactivated city disappears from GET /shops/cities`**, `rename city updates matching
shops and logs shopsUpdated`, `GET /cities is public and lists active cities`, `empty PATCH → 400`, plus 401/403
rows. Migration test: `0007 back-fills cities from existing shops`. UI `catalog.test.tsx`: `adds a category`,
`shows 409 error inline`.

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: the lists are used by the search filters (`GET /categories`, `GET /shops/cities`)
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 9.8 — Activity log viewer (P2)

**Requirements:** BUILDPLAN 9.8 · FR-ADM-08

**What to build:** read the `admin_logs` table with filters.

**Files to create or change:**
- `apps/api/src/modules/admin/logs/{routes,controller,service,repository}.ts`, `admin-logs.db.test.ts`
- `apps/web/src/app/admin/logs/page.tsx`
- `apps/web/src/components/admin/logs/{log-filters.tsx,log-table.tsx,log-table.test.tsx}`

**Database:** indexes `admin_logs_created_idx`, `admin_logs_admin_id_idx` (Phase 1), `admin_logs_target_idx` (0007).

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `GET /api/v1/admin/logs` | admin | query `{ adminId?: uuid, action?: AdminAction, targetType?: AdminTargetType, targetId?: uuid, from?: YYYY-MM-DD, to?: YYYY-MM-DD (to ≥ from), page, limit ≤ 50 = 25 }` | 200 `{ data: AdminLogEntry[], meta: { page, limit, total } }` | 400, 401, 403 |

`AdminLogEntry = { id, action, actionLabel, targetType, targetId, label, details, createdAt, admin: { id, name, email },
targetHref: string | null }` (`targetHref`: `/admin/shops/<id>`, `/admin/users/<id>`, `/admin/reviews?view=hidden`, …).

**Business rules:** newest first (`created_at DESC, id`); dates inclusive in `PLATFORM_TIMEZONE`; the log is
read-only (no update/delete route exists); `details` is returned as stored (it never holds secrets, 9.1 rule).
The 9.2 and 9.3 detail pages reuse this repository with `targetType` + `targetId`.

**UI:** filters (Admin select from `GET /admin/users?role=admin`, Action select with `ADMIN_ACTION_LABELS`, From/To
dates), `DataTable`: Time (platform tz, `DD MMM YYYY, h:mm a`), Admin, Action (badge + label), Target (label linked
to `targetHref`), Details (reason etc., truncated with full text in a `Tooltip`/expand). Empty: "No admin activity
for these filters".

**Tests:** API `admin-logs.db.test.ts`: `newest first`, `filter by admin, action, target and date range`, `invalid
action → 400`, `targetHref per target type`, plus 401/403 rows. UI `log-table.test.tsx`: `renders action label and
target link`.

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: filter by admin, action and date
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

## 5. Implementation order

1. **9.1** — audit helper, shared constants, router, migration 0007, shell and shared UI pieces. Everything else
   depends on them
2. **9.2** — shop approval: unblocks M3's core flow, Phase 10.3 (index on approve) and 11.5 (E2E admin approves)
3. **9.3** — users: small, reuses Phase 2 helpers
4. **9.4** — moderation: needs `moderated_at` from 0007 and closes the 7.4 note
5. **9.5** — dashboard: last of the P1 tasks; reads data the earlier tasks change
6. **9.7** — categories and cities (touches public search, so before the read-only views)
7. **9.6** — bookings list
8. **9.8** — log viewer: last, so every action type already exists to filter by

One commit per task: `feat(admin): 9.x <title>` (9.7 may also touch `shops`/`barber` files; still `feat(admin)`).

## 6. Risks and open questions

| # | Question or risk | Proposed answer | Needs human? |
|---|---|---|---|
| 1 | Cities: add a table or keep deriving them from shops (Phase 1 Q5)? Should the barber's city become a fixed list? | Add a `cities` table that drives the filter list. The barber's city stays free text with `<datalist>` suggestions, so a new city never blocks onboarding; admins add it to the list when it matters | **Yes** |
| 2 | Phase 8 `ShopEvents` has only `approved`/`rejected`. Should the barber hear about a suspension or reactivation? | Yes: add `suspended({ id, reason })` and `reactivated({ id })`, two templates and two notification types in 9.2 | **Yes** |
| 3 | Suspending a shop or deactivating a user with upcoming bookings: cancel them? | No auto-cancel in v1. The confirm dialog shows the count; bookings stay and the barber/customer can still act on them. Admin booking cancel is out of scope | **Yes** |
| 4 | FR-ADM-04 says "reported … shop photos", but there is no way to report a photo | No photo report button in v1. The Photos tab lists every gallery upload, newest first, with hide/unhide. Logo and cover are not moderated; suspend the shop if needed | **Yes** |
| 5 | Email the user when they are deactivated, or the author when a review is hidden? | No emails for these in v1 | No |
| 6 | Create admins or change roles from the UI? | Out of scope; the seed creates admins. Can be a Phase 11 item | No |
| 7 | Can a shop without a city or map pin be approved? | Yes; the detail page flags "Missing" fields so the admin can reject with a reason | No |
| 8 | SRS lists "documents" on `/admin/shops/[id]` | No documents table exists; left out | No |
| 9 | A deactivated user's access token works for up to 15 min | Accepted in Phase 2 (§6 Q5). Refresh tokens are revoked at once | No |
| 10 | Phase 9 depends on Phase 8 work in progress (`ShopEvents`, `NOTIFICATION_TYPES`, migration 0005) | Build only after Phase 8 is `Reviewed`. Re-check names and the migration number then | No |
| 11 | Changing the moderation queue to `moderated_at` alters a Phase 7 query and test | Intended: "keep" must clear a review without lying about `report_count`. Update ARCHITECTURE §8 review rules in the build and log the decision | No |
| 12 | Phase 10 must react to approval, suspension and owner deactivation (index / remove chunks) | 10.3 hooks `ShopEvents` and the 9.3 deactivate service; noted for the Phase 10 spec | No |

## 7. Phase verification checklist

- [ ] Every in-scope task meets its acceptance criteria
- [ ] BUILDPLAN *Definition of done* holds for every task (loading/empty/error states, 360 px, 403 tests)
- [ ] `admin-roles` test covers every admin route; `admin-audit-coverage` test covers every admin mutation
- [ ] Live check in Chrome after `npm run db:seed`: admin@demo.com approves the seed pending shop → it shows on
      `/shops` (after the cache) and the console email/notification for barber@demo.com appears; rejects and
      resubmits a shop; suspends and reactivates; deactivates customer@demo.com → their login shows "account
      deactivated"; reactivates; hides a reported review → rating on the public page changes; hides a photo; adds a
      city and sees it in the `/shops` filter; dashboard numbers and chart; bookings filters; activity log shows all of
      the above. Dark mode and 360 px
- [ ] M3 reached: MEMORY.md milestone ticked
- [ ] ARCHITECTURE §5/§7/§8 updated (admin router, `cities` table, `moderated_at` queue, `ShopEvents` additions) and
      MEMORY.md *Decisions log* entry
- [ ] MEMORY.md tracker, pipeline and session log updated
- [ ] No secrets committed. No new env vars

## 8. Implementation notes

<!-- Filled by /build-phase: deviations from this spec, with reasons. -->

Built 2026-11-24, commits `1aa0680` (9.1) … `1bb8e1c` (9.8) on base `3caa238`.

1. **Migration number.** `0007_admin` (Phase 8 took `0006_reminder_due_index`), renumbered at approval. It also
   back-fills one `cities` row per distinct shop city (`initcap(trim(city))`, case-insensitive). The back-fill is not
   covered by an automated test (the migration is already applied on the shared dev DB and CI runs a fresh DB with no
   shops); the seed now inserts five cities instead.
2. **Bookings chart has one plotted series, not two.** The dataviz validator fails gold (`--brand`) + grey
   (`--cancelled`) as a pair: the grey reads as no colour and the pair is below the normal-vision floor. The fixed
   palette has no other free hue (the rest are status colours). So the line shows non-cancelled bookings; cancelled
   counts appear in the tooltip, the caption and the table view. In dark mode `#CA8A04` is a hair above the
   validator's lightness band but passes contrast; it is the fixed brand token, so it stays.
3. **`components/ui/chart.tsx` is trimmed.** The generated `ChartTooltipContent` / `ChartLegendContent` helpers are
   unused and fail the strict lint rules, so they were removed (`bf941e7`). The dashboard uses `ChartContainer` and
   `ChartTooltip` with its own tooltip.
4. **Component file names differ slightly from §4.** One component per page instead of several: `shops/shop-list.tsx`
   (tabs + table), `shops/shop-review.tsx` (+ `shop-actions.tsx`), shared `log-history.tsx`, `users/user-list.tsx` /
   `user-detail.tsx`, `moderation/moderation-view.tsx`, `dashboard/admin-dashboard.tsx`, `bookings/booking-list.tsx`,
   `logs/log-list.tsx`, `catalog/catalog-list.tsx` (one list component for both categories and cities). Shared
   pieces added: `search-input.tsx`, `shop-picker.tsx` (picked shop id and name kept in the URL),
   `use-url-state.ts`, `lib/admin-format.ts`.
5. **Audit coverage test lands with 9.8** (`admin-audit-coverage.db.test.ts`), because it needs every mutation. It
   also asserts that its cases cover all of `ADMIN_ACTIONS`. The roles test lists every route from the start (routes
   not built yet answered 404 behind the admin chain).
6. **Small sub-routers keep the controller inline.** `stats`, `catalog`, `bookings` and `logs` define their request
   handlers in `routes.ts` (each still calls a service; no SQL in handlers). `shops`, `users` and `moderation` have
   separate `controller.ts` files.
7. **Moderation queue.** `listReportedReviews` (Phase 7) now uses the shared `reportedQueueWhere` /
   `reportedQueueOrder` (reports newer than `moderated_at`) and also returns `newReportCount`; the Phase 7 test still
   passes unchanged. ARCHITECTURE §8 updated.
8. **Barber photo manager** already showed "Hidden by admin" since Phase 3, so no change was needed there.
9. **Phase 4 test updated.** `public-search.db.test.ts` "cities lists …" now registers its made-up city in `cities`
   first, because the filter list comes from that table since 9.7 (and asserts it is absent before).
10. **Seed.** Adds the five cities and writes its `shop.approve` log rows with `details.label` (the 9.1 shape), so the
    activity log shows them properly. Seed counts test expects `cities: 5`.
11. **Schema test** expects 23 tables (adds `cities`); ARCHITECTURE §7 table list updated (it also lacked Phase 8's
    `email_verification_tokens`).
12. **Testing per task.** Each task ran lint, typecheck and its affected suites (API DB suites against the remote dev
    DB, web component suites); the full `npm run lint && npm run typecheck && npm test` ran after 9.1 and again at
    the end. Two existing tests are flaky under full-suite load on the remote DB / Windows: `jobs.db.test.ts`
    "sends the 24 h reminder once" (30 s timeout) and `reschedule-dialog.test.tsx` "confirms the new time"; both pass
    when re-run alone. Once the web runner crashed at start-up with a Windows `kill EPERM` (vitest worker), unrelated
    to the code.
13. **Live Chrome check (§7) not run** in this build: it needs `npm run db:seed`, which resets the shared dev DB. Left
    for the review or the human.
