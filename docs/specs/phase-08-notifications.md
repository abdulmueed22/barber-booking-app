# Phase 08 — Notifications — Specification

| Field | Value |
|---|---|
| Phase | 08 — Notifications (BUILDPLAN Phase 8, P1) plus deferred task 2.6 (email verification, P3) |
| Status | Implemented  <!-- Draft → Approved → Implemented → Reviewed --> |
| Milestone | — (M3 is reached at the end of Phase 9) |
| Author | Claude (phase-spec skill) |
| Created | 2026-11-23 |
| Approved | 2026-11-23 (human: "spec approved", §6 answers as proposed) |
| Base commit | `c0a2cee` |

> **Gate note.** This spec was written early, at the human's request, while Phase 7 was `Implemented` but not yet
> `Reviewed`. `/build-phase 8` must still wait until Phase 7's review passes. If the Phase 7 review changes
> `ReviewEvents`, the reviews module or `BookingEvents`, re-check §4 (tasks 8.2 and 8.3) before approving.

## 1. Goal

Customers and barbers hear about what matters without opening the app. Every booking change sends an email to the
people it affects, the barber hears when the shop is approved or rejected, customers get reminders 24 hours and 1 hour
before a visit, and logged-in users see a bell with unread in-app notifications. Real email also unlocks two auth
features that waited for it: password-reset links are emailed, and new accounts verify their email before booking.

## 2. Scope

| Task | Title | Pri | Needs | In scope? |
|---|---|---|---|---|
| 8.1 | `lib/email.ts` with `console`, `resend`, `smtp` providers; HTML templates; reset link by email | P1 | 0.4 ✅ | ✅ |
| 8.2 | Emails on booking created/confirmed/rescheduled/cancelled and shop approved/rejected | P1 | 8.1, 6.1 ✅ | ✅ (shop emails: built and unit-tested here, triggered by 9.2) |
| 8.3 | In-app notifications API + navbar bell (poll 60 s, mark read) | P2 | 8.2 | ✅ |
| 8.4 | `POST /jobs/reminders` (24 h + 1 h, idempotent) + `x-cron-secret`; `node-cron` locally; GitHub Actions schedule file | P2 | 8.2 | ✅ |
| 2.6 | Email verification on sign up (deferred from Phase 2) | P3 | 8.1 | ✅ |

**Out of scope for this phase:**
- The admin approve/reject actions (9.2). Phase 8 ships `ShopEvents` and its emails; 9.2 calls them after commit
- Notification settings and email opt-out on `/account/profile` and `/barber/settings` (SRS §3 pages). See §6 Q4
- A full `/notifications` history page. The bell shows the latest 10 (see §6 Q6)
- Emails for new reviews and replies. FR-NOTI-03 asks for in-app only, so reviews get bell items, not email
- Admin alerts for newly submitted shops (not in the SRS; the Phase 9 pending tab covers it)
- `POST /jobs/auto-no-show` and `POST /jobs/reindex-shops` (optional / Phase 10)
- Cleanup of expired tokens and old notifications (rows are small; can join the job runner later)
- Setting the production `CRON_SECRET` and GitHub secrets on the deployed API (12.4)

## 3. Prerequisites

- ✅ in MEMORY.md: 0.4, 2.1, 2.5, 5.3, 5.6, 6.1, 7.1, 7.3. Phase 7 must be `Reviewed` before the build starts
- **Accounts (optional for the build):** none are needed, because `EMAIL_PROVIDER=console` is the default and every test
  uses an in-memory sender. To see real email, the human picks one free option and records it in MEMORY.md:
  - **Brevo SMTP** (free, 300/day, sends to anyone after sender verification) or **Gmail SMTP** with an app password,
    using `EMAIL_PROVIDER=smtp`
  - **Resend** (free, 100/day; without a verified domain it only delivers to the account owner's address), using
    `EMAIL_PROVIDER=resend`
- **New dependencies (free, MIT):** `nodemailer` + `@types/nodemailer` (SMTP), `node-cron` (local schedule).
  Resend is called with `fetch` against its REST API, so no Resend SDK. Web: shadcn `popover` component (CLI add)
- **Environment variables** (the email and cron names already sit in `.env.example`; this phase validates them in
  `apps/api/src/config/env.ts` and adds the new ones):

| Name | Rule | Example |
|---|---|---|
| `EMAIL_PROVIDER` | `console` \| `resend` \| `smtp`, default `console` | `smtp` |
| `EMAIL_FROM` | required string, default `Barber Booking <no-reply@example.com>` | `Barber Booking <hello@mydomain.pk>` |
| `RESEND_API_KEY` | required when provider is `resend` | `re_…` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | all four required when provider is `smtp`; port 465 means TLS | `smtp-relay.brevo.com`, `587` |
| `CRON_SECRET` | optional; at least 16 chars when set; **required in production**. `change-me` in `.env.example` is rejected in production | random 32 chars |
| `ENABLE_LOCAL_CRON` *(new)* | `0`/`1`, default `0`. `1` runs the reminder job every 15 min in-process (dev only; ignored in production and test) | `1` |

  A missing provider key fails startup with the existing `EnvError` message style. `EMAIL_PROVIDER=console` in
  production logs a startup warning `email_console_in_production` but does not fail (see §6 Q3).

## 4. Task specifications

### Shared contracts (used by several tasks)

**Composition.** All side effects live in a new `apps/api/src/modules/notifications/` module.
`createNotifier({ db, email, appUrl, logger })` in `notifier.ts` returns:

```ts
type Notifier = {
  bookingEvents: BookingEvents;   // existing type from modules/bookings/events.ts
  reviewEvents: ReviewEvents;     // existing type from modules/reviews/events.ts
  shopEvents: ShopEvents;         // new, modules/shops/events.ts
  drain(): Promise<void>;         // resolves when every queued job has settled (tests, graceful shutdown)
};
```

- Each event handler **returns immediately**. It queues one background job with `setImmediate` that loads the
  recipients, inserts in-app rows (8.3) and sends emails (8.2). The job's promise sits in a `Set` that `drain()` awaits.
  A failure is logged as `notification_failed` with `{ event, bookingId | reviewId | shopId, err: error.name }`, never
  the address or body. This meets *"never block the request"* even with a slow SMTP server
- `server.ts` builds the real notifier and passes `bookingEvents`, `reviewEvents` and `shopEvents` to `createApp`.
  `createApp` keeps its current rule: an event dependency that is not passed is a no-op, so existing tests are unchanged.
  On `SIGTERM`, `shutdown` awaits `notifier.drain()` (max 5 s) before closing the pool
- Recipients are loaded fresh by id (`notifications/repository.ts` → `findBookingParties(db, bookingId)`) as
  `{ customer: { id, name, email, isActive } | null, barber: { id, name, email, isActive }, shop: { name, slug, timezone } }`.
  Inactive users get no email and no in-app row. Walk-ins (no customer) already emit no events
- New `ShopEvents` in `apps/api/src/modules/shops/events.ts`, same pattern as `BookingEvents`:
  `approved(shop: { id })`, `rejected(shop: { id, reason })`, plus `noopShopEvents` and `emitShopSafely`
- `AppDeps` gains `shopEvents?: ShopEvents` and `emailSender?: EmailSender` (the latter used by auth, see 8.1 and 2.6)

**Who hears what** (one matrix for email (8.2) and in-app (8.3)):

| Event | Trigger | Customer email | Barber email | Customer bell | Barber bell |
|---|---|---|---|---|---|
| `created`, status `confirmed` | customer books at auto-confirm shop | "Booking confirmed" | "New booking" | — | `booking_created` |
| `created`, status `pending` | customer books at manual shop | "Booking request received" | "New booking request: please confirm" | — | `booking_created` |
| `confirmed` | barber confirms | "Booking confirmed" | — (own action) | `booking_confirmed` | — |
| `rescheduled` | customer reschedules | "Booking moved" (+ "awaiting confirmation" when pending) | "Booking moved" | — | `booking_rescheduled` |
| `cancelled`, `cancelledBy = customer` | customer cancels | "You cancelled" | "Booking cancelled by customer" | — | `booking_cancelled` |
| `cancelled`, `cancelledBy = barber` | barber cancels | "Your booking was cancelled" + reason | — (own action) | `booking_cancelled` | — |
| review `created` | customer reviews | — | — | — | `review_created` |
| review `replied` | barber replies | — | — | `review_replied` | — |
| shop `approved` | admin (9.2) | — | "Your shop is live" | — | `shop_approved` |
| shop `rejected` | admin (9.2) | — | "Your shop needs changes" + reason | — | `shop_rejected` |
| reminder 24 h / 1 h | job (8.4) | "Reminder: tomorrow / in 1 hour" | — | — | — |

Rule: nobody is emailed or notified about their own action, except the customer's confirmation copy of their own
booking, reschedule or cancellation (a receipt they expect).

---

### Task 8.1 — Email service and templates

**Requirements:** BUILDPLAN 8.1 · FR-NOTI-01/02/04 (delivery) · FR-AUTH-06 (reset link) · ARCHITECTURE §2, §10, §13

**What to build:** one `EmailSender` interface with three providers chosen by `EMAIL_PROVIDER`, a memory sender for
tests, a small template library, and the password-reset link sent through it.

**Files to create or change:**
- `apps/api/src/lib/email.ts`: types, `createEmailSender(env)`, the three providers, `MemoryEmailSender`
- `apps/api/src/lib/email.test.ts`
- `apps/api/src/modules/notifications/templates/layout.ts`: shared HTML shell, `escapeHtml`, `EMAIL_COLORS`
- `apps/api/src/modules/notifications/templates/*.ts`: one file per family (`auth.ts`, `booking.ts`, `shop.ts`,
  `reminder.ts`), each exporting pure functions
- `apps/api/src/modules/notifications/templates/templates.test.ts`
- `apps/api/src/modules/auth/reset-link.ts`: body replaced with `sendEmail(passwordResetEmail(...))`
- `apps/api/src/modules/auth/service.ts`: forgot-password stops awaiting delivery (see rule 6)
- `apps/api/src/config/env.ts` + `env.test.ts`: the rules in §3
- `.env.example`: comments for `ENABLE_LOCAL_CRON`, the provider rules and the free-tier notes

**Database:** none.

**API contract:** no new routes.

**Interfaces:**

```ts
export type EmailMessage = { to: string; subject: string; html: string; text: string };
export interface EmailSender { send(message: EmailMessage): Promise<void> }
export function createEmailSender(env: Env, log?: Logger): EmailSender;
export class MemoryEmailSender implements EmailSender { sent: EmailMessage[]; send(...); clear(): void }
export type RenderedEmail = { subject: string; html: string; text: string };
```

**Business rules:**
1. `console` logs `info { event: 'email', to, subject }`. Outside production it also logs `text`, so developers can
   open reset and verify links. In production it never logs the body (it can hold a live token)
2. `resend` posts to `https://api.resend.com/emails` with `Authorization: Bearer RESEND_API_KEY`, body
   `{ from: EMAIL_FROM, to: [to], subject, html, text }`, 10 s timeout (`AbortSignal.timeout`). A non-2xx answer
   throws `EmailDeliveryError` with the status code only
3. `smtp` uses one pooled Nodemailer transport (`secure: port === 465`, 10 s connection and socket timeouts),
   created once per process
4. Switching `EMAIL_PROVIDER` changes delivery with no code change (BUILDPLAN *Done when*)
5. Templates are pure: `(data) => RenderedEmail`. Every interpolated value passes through `escapeHtml`. Every email
   has a plain-text part, a heading, one primary button linking to `APP_URL` + a relative path, and a footer
   ("You get this email because you have an account at Barber Booking."). Times use the shop time zone and the
   project format `DD MMM YYYY, h:mm a` (`date-fns-tz`), prices `PKR 1,500.00` with the shared formatter
6. Forgot-password keeps its current response and token logic, but calls `deliverResetLink` without `await`
   (`void … .catch(log)`), so response time no longer depends on mail delivery or on whether the email exists. This
   closes the Phase 2 review's Low "forgot-password timing" note
7. Email HTML cannot use CSS variables or web fonts reliably, so `EMAIL_COLORS` in `layout.ts` is the **only** place
   where the CLAUDE.md §5 hex values are copied (light palette: background `#FAFAF9`, card `#FFFFFF`, text `#0C0A09`,
   muted text `#57534E`, header `#1C1917`, button `#A16207` with `#FFFFFF` text, border `#D6D3D1`). Headings use
   `'Playfair Display', Georgia, serif`, body `Inter, Arial, sans-serif`. Table layout, inline styles, max width 600 px
   (readable at 360 px), button at least 44 px tall. No images, so nothing breaks when images are blocked

**Templates in this task:** `passwordResetEmail({ name, url })` (30-minute link), `verifyEmail({ name, url })`
(used by 2.6). Booking, shop and reminder templates are written in 8.2 and 8.4 in the same folder.

**Edge cases:** names or reasons with `<script>` or `&` render escaped; an SMTP timeout rejects within ~10 s and is
logged by the caller; an empty `EMAIL_FROM` fails env validation.

**Tests:**
- Unit `email.test.ts`: `console provider logs to and subject`, `console provider hides the body in production`,
  `resend provider posts the expected body` (stub `fetch`), `resend non-2xx throws EmailDeliveryError without the key`,
  `createEmailSender picks the provider from env`
- Unit `env.test.ts`: `resend without RESEND_API_KEY fails`, `smtp needs all four SMTP vars`,
  `CRON_SECRET is required in production`, `CRON_SECRET change-me is rejected in production`
- Unit `templates.test.ts`: `escapes HTML in every field`, `every template has text, subject and an APP_URL link`,
  `formats times in the shop time zone`
- API `auth.forgot.test.ts` (update): the reset link reaches an injected `MemoryEmailSender`; the response does not
  wait for a sender that never resolves

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: switching `EMAIL_PROVIDER` changes delivery, no code change
- [ ] Forgot-password emails the link with every provider and never logs it in production
- [ ] No secret or full email body appears in any production log line
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 8.2 — Booking and shop status emails

**Requirements:** BUILDPLAN 8.2 · FR-NOTI-01, FR-NOTI-04 · ARCHITECTURE §8 ("queue notifications"), §10

**What to build:** the real `BookingEvents` and `ShopEvents` in the notifier, sending the emails in the matrix above.

**Files to create or change:**
- `apps/api/src/modules/notifications/notifier.ts`, `notifier.test.ts`
- `apps/api/src/modules/notifications/repository.ts`: `findBookingParties`, `findShopOwner(db, shopId)`
- `apps/api/src/modules/notifications/templates/booking.ts`, `shop.ts`
- `apps/api/src/modules/shops/events.ts` (new `ShopEvents`)
- `apps/api/src/app.ts` (`AppDeps.shopEvents`), `apps/api/src/server.ts` (build the notifier, drain on shutdown)

**Database:** none.

**API contract:** no new routes. Existing routes keep their responses and status codes.

**Business rules:**
1. Handlers run only after commit (already guaranteed by `emitSafely` call sites) and return before any I/O
2. Email content per template: shop name, service names, staff name, start time in the shop zone, total price,
   status, and a button. Customer emails link to `/account/bookings`; barber emails to `/barber/bookings`
   (manual-confirm "please confirm" emails too). Shop emails link to `/barber/shop`
3. Barber emails show the customer's **name only**, never their email or phone
4. Barber-cancel emails include the barber's reason (escaped). Rejection emails include `shops.reject_reason`
5. A failed send for one recipient does not stop the other recipient's email or the in-app rows
6. `shopEvents.approved/rejected` are callable now and unit-tested through the notifier. Nothing calls them until
   9.2, whose acceptance criterion "barber gets email" is checked in Phase 9

**Edge cases:** booking deleted between commit and job (parties not found → log `notification_skipped`, no throw);
inactive barber or customer (skipped); shop name with HTML (escaped).

**Tests:**
- Unit `notifier.test.ts` (test DB + `MemoryEmailSender`, `await notifier.drain()`):
  `created at auto-confirm shop emails customer "confirmed" and barber`,
  `created at manual shop emails "request received" and "please confirm"`,
  `confirmed emails only the customer`, `rescheduled emails both`,
  `customer cancel emails both`, `barber cancel emails only the customer with the reason`,
  `inactive customer gets nothing`, `a failing sender is logged and other sends continue`,
  `shop approved emails the owner`, `shop rejected includes the reason`,
  `handler returns before the sender resolves`
- API: one wiring test in `bookings.events.test.ts`: `POST /bookings` answers 201 while a never-resolving sender is
  pending, and the memory sender holds both emails after `drain()`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: sent after the transaction commits; failures logged, never block the request
- [ ] Every row of the matrix above that has an email is covered by a test
- [ ] Shop approved/rejected emails exist and are tested; wiring is left to 9.2 and noted in MEMORY.md
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 8.3 — In-app notifications API and bell (P2)

**Requirements:** BUILDPLAN 8.3 · FR-NOTI-03 · SRS API table (`GET /notifications`, `PATCH /notifications/:id/read`) ·
ARCHITECTURE §10

**What to build:** the notifier also inserts `notifications` rows; three routes; a polling bell in every logged-in
header.

**Files to create or change:**
- `packages/shared/src/notifications.ts`: `NOTIFICATION_TYPES` (`booking_created`, `booking_confirmed`,
  `booking_rescheduled`, `booking_cancelled`, `review_created`, `review_replied`, `shop_approved`, `shop_rejected`),
  `NotificationType`, `Notification` type, `listNotificationsQuerySchema`; exported from the package index
- `apps/api/src/modules/notifications/{routes,controller,service,repository,schemas}.ts`, `notifications.test.ts`
- `apps/api/src/modules/notifications/notifier.ts`: insert rows per the matrix (one `INSERT` per event)
- `apps/api/src/app.ts`: mount `v1.use('/notifications', notificationRoutes())`
- `apps/web/src/components/ui/popover.tsx` (shadcn CLI add)
- `apps/web/src/lib/queries/notifications.ts`: `useNotifications`, `useMarkNotificationRead`, `useMarkAllRead`
- `apps/web/src/components/layout/notification-bell.tsx`, `notification-bell.test.tsx`
- `apps/web/src/components/layout/site-header.tsx` (bell before `UserMenu` when logged in),
  `apps/web/src/components/barber/barber-shell.tsx` (bell in `MobileTopBar`) and `barber-sidebar.tsx` (bell in the
  sidebar header on desktop). Phase 9's admin layout reuses the same component

**Database:** the `notifications` table and index `(user_id, read_at, created_at)` exist since Phase 1. No migration.
`type` stays `varchar(50)`, validated by `NOTIFICATION_TYPES` in code (Phase 1 spec decision).

**Row content** (`title` ≤ 150, `body` ≤ 500, `link` is a relative path):

| Type | Title | Body | Link |
|---|---|---|---|
| `booking_created` | "New booking" / "New booking request" | `{customer} · {services} · {time}` | `/barber/bookings` |
| `booking_confirmed` | "Booking confirmed" | `{shop} · {time}` | `/account/bookings` |
| `booking_rescheduled` | "Booking moved" | `{customer} · new time {time}` | `/barber/bookings` |
| `booking_cancelled` | "Booking cancelled" | `{who} · {time}` (+ reason for the customer) | per recipient |
| `review_created` | "New {n}-star review" | first 120 chars of the comment, or none | `/barber/reviews` |
| `review_replied` | "{shop} replied to your review" | — | `/account/reviews` |
| `shop_approved` | "Your shop is live" | — | `/barber/shop` |
| `shop_rejected` | "Your shop needs changes" | reason, first 300 chars | `/barber/shop` |

**API contract:** all routes are behind `authenticate` and `noStore`. Every role (customer, barber, admin) may call them
for **their own** rows only.

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `GET /api/v1/notifications` | any logged-in user, own rows | query `{ unread?: '1', page?: int ≥1 = 1, limit?: int 1–50 = 10 }` | 200 `{ data: Notification[], meta: { page, limit, total, unreadCount } }`, newest first | 400 VALIDATION, 401 |
| `PATCH /api/v1/notifications/:id/read` | any logged-in user, owner only | params `{ id: uuid }` | 200 `Notification` | 400 VALIDATION, 401, 403 `NOT_OWNER`, 404 `NOTIFICATION_NOT_FOUND` |
| `POST /api/v1/notifications/read-all` | any logged-in user, own rows | none | 200 `{ updated: number }` | 401 |

`Notification = { id, type, title, body: string | null, link: string | null, readAt: string | null, createdAt: string }`.

**Business rules:**
1. Ownership in the service: a row whose `user_id` is not `req.user.id` answers 403 `NOT_OWNER` (unknown id → 404)
2. Mark read is idempotent: an already-read row keeps its first `read_at` and still answers 200
3. `read-all` updates only the caller's unread rows
4. `unreadCount` is always the caller's total unread count, whatever the filter, so the bell needs one request
5. Review payloads carry no comment text (Phase 7 contract), so the notifier loads the comment by review id for the
   `review_created` body. Hidden reviews create no row

**UI — `NotificationBell` (client component):**
- shadcn `Popover` with `align="end"`. Trigger: ghost icon button, lucide `Bell`, 44 × 44 px, `cursor-pointer`,
  `focus-visible` ring, `aria-label="Notifications, {n} unread"` (or "Notifications" when 0). Badge: `bg-brand
  text-brand-foreground`, top-right, shows `1`–`9` or `9+`, hidden at 0 (the label carries the count, so color is
  never the only signal)
- One visually hidden `role="status" aria-atomic="true"` element says "{n} unread notifications" only when the count
  goes up, per the ui-ux-pro-max *Contextual Live Badge Updates* rule (no bare-number live region)
- Data: `useNotifications()` = TanStack Query on `GET /notifications?limit=10`, `refetchInterval: 60_000`,
  `refetchIntervalInBackground: false`, refetch on window focus and when the popover opens. Only rendered for a
  logged-in user (`useMe`), so guests never poll
- Panel: width `w-[calc(100vw-2rem)] max-w-sm`, header "Notifications" (Playfair) with a "Mark all as read" text button
  (disabled at 0 unread), then a list (`<ul>`) of up to 10 items. Each item is a link button: title (`font-medium` when
  unread), body (`text-muted-foreground`, 2 lines max), relative time ("5 min ago", `date-fns`
  `formatDistanceToNowStrict`, with the full time in `title`), and for unread a small `bg-brand` dot plus sr-only
  "Unread". Hover `bg-accent`, transitions 150–200 ms, `motion-reduce:transition-none`
- Clicking an item marks it read (optimistic update of the cached list and count, rollback + toast on error), closes
  the popover and navigates to `link`
- States: loading → three skeleton rows; empty → `BellOff` icon + "You're all caught up"; error → "Couldn't load
  notifications" + Retry button. A failed background poll keeps the last good data
- Keyboard: Enter/Space opens, focus moves into the panel, Escape closes and returns focus to the bell, Tab moves
  through items. Works at 360 px: in the public header the bell sits between the search icon and the avatar without
  wrapping; in the barber mobile top bar it sits at the right end

**Edge cases:** a user with hundreds of rows (paged, limit ≤ 50); `link` missing → item marks read but does not
navigate; logout while a poll is in flight (query cleared with the auth cache, as `useMe` does today).

**Tests:**
- API `notifications.test.ts`: `lists own notifications newest first with unreadCount`, `unread=1 filters`,
  `limit over 50 → 400`, `401 without session`, `PATCH marks own row read`, `PATCH is idempotent`,
  `PATCH another user's row → 403 NOT_OWNER`, `PATCH unknown id → 404`, `read-all only touches own rows`,
  `admin and barber can read their own rows` (role coverage; no role is denied the route itself)
- Unit `notifier.test.ts` (extend): one row per matrix entry with the right recipient, type and link; inactive users
  get none
- UI `notification-bell.test.tsx`: `hides the badge at 0`, `shows 9+ above 9`, `accessible label includes count`,
  `empty state`, `error state with retry`, `clicking an item marks it read and navigates`,
  `mark all as read clears the badge`, `not rendered for guests`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: unread count updates (poll every 60 s, mark read, mark all)
- [ ] FR-NOTI-03: new bookings, cancellations and reviews appear in the bell for the right user
- [ ] Every route has a 403 test for another user's row
- [ ] Loading, empty and error states; works at 360 px; keyboard and screen-reader behaviour as above
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 8.4 — Reminder job and schedule (P2)

**Requirements:** BUILDPLAN 8.4 · FR-NOTI-02 · ARCHITECTURE §2 (scheduled jobs), §10, §14

**What to build:** a protected, idempotent job endpoint, an in-process schedule for local development, and a GitHub
Actions schedule file for production.

**Files to create or change:**
- `apps/api/src/modules/jobs/{routes,controller,reminders-service,repository}.ts`, `jobs.test.ts`
- `apps/api/src/middleware/cronSecret.ts` + test
- `apps/api/src/modules/notifications/templates/reminder.ts`
- `apps/api/src/modules/bookings/repository.ts`: `moveBooking` also sets `reminder_24h_sent_at` and
  `reminder_1h_sent_at` to `NULL`
- `apps/api/src/app.ts`: mount `v1.use('/jobs', jobRoutes({ cronSecret, email, now }))`
- `apps/api/src/server.ts`: when `ENABLE_LOCAL_CRON=1` and not production/test, `node-cron` runs the reminder service
  every 15 min (`*/15 * * * *`) directly, without HTTP
- `.github/workflows/cron.yml`

**Database:** columns `bookings.reminder_24h_sent_at` and `reminder_1h_sent_at` exist since Phase 1. The existing
booking indexes lead with `shop_id` or `customer_id`, so the window query has no index on `starts_at` alone. Add one
migration with a partial index `bookings_reminder_due_idx ON bookings (starts_at) WHERE status = 'confirmed' AND
customer_id IS NOT NULL` (Drizzle `index().on(t.startsAt).where(sql…)`).

**API contract:**

| Method & path | Auth / roles | Request | Success | Errors |
|---|---|---|---|---|
| `POST /api/v1/jobs/reminders` | no user session; header `x-cron-secret` must equal `CRON_SECRET` | no body | 200 `{ sent24h: number, sent1h: number, failed: number }` | 401 `CRON_UNAUTHORIZED` (missing or wrong header), 503 `JOBS_DISABLED` (no `CRON_SECRET` configured), 429 |

**Business rules:**
1. `cronSecret` middleware compares SHA-256 digests of header and secret with `crypto.timingSafeEqual`. Rate limit
   10/min per IP. A logged-in user's cookies grant nothing here
2. Eligible booking: `status = 'confirmed'`, `customer_id IS NOT NULL`, customer active, and:
   - **24 h:** `reminder_24h_sent_at IS NULL`, `starts_at > now + 1 h`, `starts_at <= now + 24 h`, and
     `created_at <= starts_at - 24 h` (a booking made less than a day ahead already got its confirmation email)
   - **1 h:** `reminder_1h_sent_at IS NULL`, `starts_at > now`, `starts_at <= now + 1 h`, and
     `created_at <= starts_at - 1 h`
3. **Claim, then send** (idempotent): in one statement
   `UPDATE bookings SET reminder_24h_sent_at = now WHERE id IN (SELECT id … FOR UPDATE SKIP LOCKED LIMIT 200) AND
   reminder_24h_sent_at IS NULL RETURNING id`, then send to each claimed id. Two overlapping runs never claim the same
   row. A send that fails after the claim is logged (`reminder_failed`, booking id) and counted in `failed`; it is not
   retried (at-most-once beats a duplicate reminder; see §6 Q2)
4. A missed 24 h window (job down) is skipped, not sent late; the 1 h reminder still goes out
5. Rescheduling clears both stamps, so the new time gets fresh reminders. Cancelled, completed, no-show and pending
   bookings never get reminders
6. Reminder email: "Reminder: your booking tomorrow at {time}" / "… in 1 hour", shop name, address, staff, services,
   a "View booking" button to `/account/bookings` and, when lat/lng exist, a "Directions" link to
   `https://www.openstreetmap.org/?mlat=…&mlon=…`
7. `.github/workflows/cron.yml`: `on: schedule: - cron: '*/15 * * * *'` and `workflow_dispatch`. One step runs
   `curl -fsS -X POST -H "x-cron-secret: $CRON_SECRET" "$API_URL/api/v1/jobs/reminders"` with both values from
   repository secrets. When `API_URL` is not set the step prints "API_URL secret not set, skipping" and exits 0, so
   the schedule is harmless until 12.4 configures it. `permissions: {}`, `timeout-minutes: 5`

**Edge cases:** booking exactly at the window edges (inclusive end, exclusive start, tested); a job run while the
customer cancels (the claim ignores non-confirmed rows); clock in tests injected through `now`.

**Tests:**
- API `jobs.test.ts` (pinned `now`, `MemoryEmailSender`): `401 without header`, `401 with wrong secret`,
  `503 when CRON_SECRET is not configured`, `a customer cookie alone → 401`,
  `sends the 24 h reminder once inside the window`, `running twice sends each reminder once` (BUILDPLAN *Done when*),
  `two parallel runs send each reminder once`, `sends the 1 h reminder`, `skips pending, cancelled and walk-in bookings`,
  `skips a booking created inside the window`, `reschedule clears the stamps and the new time is reminded`,
  `a failing sender counts failed and does not retry`
- Unit `cronSecret.test.ts`: equal, different length, missing header

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: running twice sends each reminder once
- [ ] Locally, `ENABLE_LOCAL_CRON=1 npm run dev` logs a reminder run every 15 min
- [ ] `cron.yml` is valid and exits 0 when its secrets are missing
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 2.6 — Email verification (P3, deferred from Phase 2)

**Requirements:** BUILDPLAN 2.6 · FR-AUTH-06 · Phase 2 spec §4 task 2.6 note · ARCHITECTURE §6

**What to build:** a 24-hour, single-use verification link emailed on sign up, a verify page, a resend action, a banner
for unverified users, and a verified-email requirement on `POST /bookings`.

**Files to create or change:**
- `apps/api/src/db/schema/users.ts`: `emailVerificationTokens` table; generated migration
- `apps/api/src/modules/auth/{routes,controller,service,repository}.ts`, `verify-email.test.ts`
- `packages/shared/src/schemas/auth.ts`: `verifyEmailSchema`
- `apps/api/src/modules/bookings/service.ts`: verified check in `create`
- `apps/api/src/db/seed.ts` and `apps/api/src/test/users.ts`: demo and test users are created verified (test helper
  option `emailVerified: false` for the new cases)
- `apps/web/src/app/(auth)/verify-email/page.tsx` + `verify-email-view.tsx` (client)
- `apps/web/src/components/auth/verify-email-banner.tsx`, test; shown in `SiteHeader` layouts and `BarberShell`
- `apps/web/src/lib/queries/auth.ts`: `useVerifyEmail`, `useResendVerification`
- `apps/web/src/components/booking/*`: handle `EMAIL_NOT_VERIFIED`

**Database:** new table `email_verification_tokens`, same shape as `password_reset_tokens`: `id` uuid PK, `user_id`
uuid not null → `users` on delete cascade, `token_hash` text not null unique, `expires_at` timestamptz not null,
`used_at` timestamptz, timestamps; index on `user_id`. The same migration runs
`UPDATE users SET email_verified = true` so accounts that exist before this phase (demo and dev data) keep working
(see §6 Q5).

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `POST /api/v1/auth/verify-email` | public (the token is the credential) | `{ token: string 1–200 }` | 200 `{ message: 'Email verified' }` | 400 VALIDATION, 400 `VERIFY_TOKEN_INVALID` (unknown, used or expired), 429 |
| `POST /api/v1/auth/resend-verification` | any logged-in user | none | 202 `{ message }` | 401, 409 `ALREADY_VERIFIED`, 429 |
| `POST /api/v1/bookings` (changed) | customer | unchanged | unchanged | **new** 403 `EMAIL_NOT_VERIFIED` before any slot work |

**Business rules:**
1. Tokens: 32 random bytes, base64url, stored as an HMAC hash with `JWT_REFRESH_SECRET` (same helper as reset tokens),
   valid 24 h, single use. Consuming is one guarded `UPDATE … WHERE used_at IS NULL AND expires_at > now RETURNING`
2. Register (customer and barber) creates a token and sends `verifyEmail` without awaiting (link
   `APP_URL/verify-email?token=…`). Registration still logs the user in as today
3. Verify sets `users.email_verified = true` and consumes the token in one transaction. Verifying does not need a
   session, so a link opened on another device works
4. Resend invalidates the user's unused tokens and issues a new one. Rate limit: 3 per hour per user (`byUser`) and the
   verify route 10/min per IP
5. Only `POST /bookings` requires a verified email. Reschedule, cancel, reviews, favourites and the barber dashboard do
   not. Walk-ins are untouched. Admins are seeded verified
6. `GET /auth/me` already returns `emailVerified`; the web reads it from `useMe`

**UI:**
- `/verify-email?token=` (auth layout, `CenteredCard`): the client view POSTs the token once on mount (POST, not a GET
  link handler, so link scanners and prefetch cannot consume it). States: verifying (spinner + "Verifying your
  email…"), success (`CheckCircle2` in success color + "Email verified" + button to `/shops` or `/barber`), invalid
  (`XCircle` + "This link is invalid or has expired" + "Send a new link" when logged in, else "Log in to get a new
  link"). It invalidates the `me` query on success
- `VerifyEmailBanner`: shown when logged in and `emailVerified === false`, under the header on public and customer
  pages and above page content in `BarberShell`. Warning style (`bg-warning text-warning-foreground`, the existing `--warning` token) with lucide
  `MailWarning`, text "Verify your email to book appointments. We sent a link to {email}." and a "Resend link" button
  (44 px, shows "Sent" for 60 s after success, toast on error, rate-limit message on 429). Not dismissible, since
  booking depends on it. `role="status"`; wraps cleanly at 360 px (no ui-ux-pro-max match for banners; built from its
  general accessibility and touch rules)
- Booking flow: the confirm step disables "Confirm booking" for unverified customers with the same message and resend
  button; a 403 `EMAIL_NOT_VERIFIED` from the API shows the same message instead of a generic error

**Edge cases:** clicking the link twice (second → invalid, but the user is already verified: the view shows success
when `me.emailVerified` is true); verifying a deactivated user's token (allowed, login still blocked by Phase 9);
email changes are not supported yet, so no re-verification flow.

**Tests:**
- API `verify-email.test.ts`: `register sends a verify email` (memory sender), `verify with valid token sets
  email_verified`, `token is single use`, `expired token → 400`, `unknown token → 400`,
  `resend → 202 and old token stops working`, `resend when verified → 409`, `resend without session → 401`,
  `resend over 3/hour → 429`
- API `bookings.create.test.ts` (extend): `unverified customer → 403 EMAIL_NOT_VERIFIED`; barber and admin still 403
  by role as before
- UI: `verify-email-view` success, invalid and already-verified states; `verify-email-banner` shows only when
  unverified and resends

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: unverified users see a banner; booking requires a verified email
- [ ] Seeded demo users and pre-existing users stay able to book
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

## 5. Implementation order

1. **8.1** first: every other task sends email through `EmailSender` and its templates. Commit
   `feat(notifications): 8.1 email service and templates`
2. **2.6** next: it only needs 8.1 and changes test fixtures (verified users) that later tasks' tests rely on. Doing
   it early avoids touching those fixtures twice. Commit `feat(auth): 2.6 email verification`
3. **8.2**: builds the notifier and its background queue, which 8.3 extends. Commit
   `feat(notifications): 8.2 booking and shop emails`
4. **8.3**: adds in-app rows to the same notifier, then the API and bell. Commit
   `feat(notifications): 8.3 in-app notifications and bell`
5. **8.4** last: reuses the templates and the notifier's party lookup. Commit
   `feat(jobs): 8.4 reminder job and schedule`

Also in the build: update ARCHITECTURE §10 (notifier queue, who-hears-what matrix, `unreadCount`, reminder claim rule,
`ENABLE_LOCAL_CRON`), §6 (verification), §13 (new env var) and add the decisions to MEMORY.md.

## 6. Risks and open questions

| # | Question or risk | Proposed answer | Needs human? |
|---|---|---|---|
| 1 | Should the barber also get an email for their own confirm/cancel, as FR-NOTI-01 reads literally? | No. Only the other party, plus the customer's receipt of their own actions (matrix in §4) | **Yes** |
| 2 | Reminders are claimed before sending, so a provider outage loses that reminder | Accept at-most-once: a duplicate reminder is worse, and failures are logged and counted | No |
| 3 | `EMAIL_PROVIDER=console` in production silently sends nothing | Warn at startup now; Phase 12 sets a real provider and can make it required | **Yes** |
| 4 | SRS lists "notification settings" on profile/settings pages, but BUILDPLAN has no task | Leave out of Phase 8. Transactional emails always go out; a settings toggle can come with `/account/profile` (Phase 11) | **Yes** |
| 5 | Turning on verification would lock out existing dev/demo accounts | The migration marks all existing users verified; only new sign-ups verify | **Yes** |
| 6 | No full notifications history page | The bell shows the latest 10 with "Mark all as read"; the API already pages, so a page can be added later | No |
| 7 | Remind pending (unconfirmed) bookings too? | No, confirmed only; a pending booking may never happen | **Yes** |
| 8 | Resend's free tier only emails the owner without a domain | Recommend Brevo SMTP or Gmail SMTP for real testing; `console` for development | No |
| 9 | Render free sleeps; a GitHub-scheduled call wakes it (cold start ~30–60 s) and GitHub may delay schedules | Acceptable for a 15-min job; the window rules tolerate late runs; 12.4 verifies | No |
| 10 | Background jobs in tests could outlive a test's DB | Tests that need delivery await `notifier.drain()`; other tests keep the no-op events | No |
| 11 | Phase 7 not reviewed yet | Build waits for the Phase 7 review; re-check `ReviewEvents` if it changes | No |

## 7. Phase verification checklist

- [ ] Every in-scope task meets its acceptance criteria
- [ ] BUILDPLAN *Definition of done* holds for every task
- [ ] Live check: register a new customer → verify link in the API log → banner disappears → book → both emails appear
      in the log → barber sees the bell badge within 60 s → barber confirms → customer bell updates
- [ ] `POST /jobs/reminders` with the secret twice in a row sends each reminder once
- [ ] MEMORY.md tracker (8.1–8.4 and 2.6), pipeline and session log updated; 9.2 note about calling `ShopEvents`
- [ ] No secrets committed. New env vars are in `.env.example`

## 8. Implementation notes

Built 2026-11-24 from base `c0a2cee`: 8.1 `0179dd1` · 2.6 `0667e9c` · 8.2 `3d908b8` · 8.3 `c7c2563` · 8.4 `85ace5a` (+ lint fix `7e84b91`).

1. **`CRON_SECRET=change-me` outside production.** §3 says "at least 16 chars when set", but `.env.example` ships the
   9-char placeholder, so a fresh `.env` would fail to start. The placeholder is accepted outside production (and still
   refused in production); any other value needs 16+ chars
2. **Price format.** `formatPrice` moved from `apps/web/src/lib/format.ts` to `@barber/shared` (web re-exports it), so
   emails and UI match: `PKR 1,500` for whole rupees, `PKR 1,500.50` otherwise (§4 8.1 rule 5 showed `PKR 1,500.00`)
3. **`ResetLink` gained `name`** so the reset email can greet the user. `deliverResetLink` now sends through
   `EmailSender`; the `AppDeps.deliverResetLink` test hook is kept
4. **Admin/system cancels** are not in the matrix. Neither party acted, so both get an email and a bell row (customer:
   "Your booking was cancelled" + reason; barber: "Booking cancelled" + reason)
5. **Test file names.** DB-backed tests use the project's `*.db.test.ts` suffix (the `db` Vitest project):
   `notifier.db.test.ts`, `notifications.db.test.ts`, `jobs.db.test.ts`, `verify-email.db.test.ts` and
   `bookings-events.db.test.ts` (spec: `bookings.events.test.ts`). The forgot-password cases went into the existing
   `password-reset.db.test.ts` (spec: `auth.forgot.test.ts`)
6. **Reminder column names.** The Phase 1 columns are `reminder24h_sent_at` / `reminder1h_sent_at` (Drizzle snake_case
   puts no underscore before digits); the raw claim SQL uses those, not `reminder_24h_sent_at` as written in §4
7. **Commit scope.** Because of a failed helper script, the `moveBooking` stamp reset (8.4) and the three 8.3/8.4 error
   codes landed in the 2.6 commit `0667e9c`; a parallel session's Phase 9 MEMORY entry is in that commit too. The code
   is unchanged by this; only the commit grouping differs
8. **Error codes added:** `VERIFY_TOKEN_INVALID`, `ALREADY_VERIFIED`, `EMAIL_NOT_VERIFIED`, `NOTIFICATION_NOT_FOUND`,
   `CRON_UNAUTHORIZED`, `JOBS_DISABLED`
9. **Migrations:** `0005_email_verification` (table + `UPDATE users SET email_verified = true`) and
   `0006_reminder_due_index`. Both applied to the dev database. The draft Phase 9 spec plans `0006_admin`; it must take
   `0007`
10. **Bell placement.** Public header between search and avatar; barber mobile top bar at the right end; barber sidebar
    header on desktop only (`lg:`), so phones show one bell. The verify banner shows under the site header (public,
    customer and auth pages), inline in `BarberShell`, and inline on the booking confirm step
11. **Not verified live in a browser** this session (spec §7 live check). Local cron start was checked
    (`local_cron_enabled` log with `ENABLE_LOCAL_CRON=1`); a 15-minute tick was not waited for. `cron.yml` skip path was
    run locally (exit 0)
12. **Flaky timeouts.** In the full API run during 2.6, two existing tests (`auth.db` hash check, `cancel-reschedule`
    409) timed out while the web suite ran in parallel on a slow Neon connection; both pass on re-run (47/47)
