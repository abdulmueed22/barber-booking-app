# Phase 06 — Barber booking management — Specification

| Field | Value |
|---|---|
| Phase | 06 — Barber booking management (BUILDPLAN Phase 6, P1) |
| Status | Implemented  <!-- Draft → Approved → Implemented → Reviewed --> |
| Milestone | **M2** core product: search + booking + barber booking management |
| Author | Claude (phase-spec skill) |
| Created | 2026-11-19 |
| Approved | 2026-11-23 (human: "draft approved", all §6 answers as proposed) |
| Base commit | `3927bc2` |

> Drafted while Phase 5 is still being built (human decision, 2026-11-19: "phase 5 is on build. Meanwhile you can
> make spec document of phase 6 but the build will not start until phase 5 is done with review").
> The pipeline gate is waived for the **spec only**. `/build-phase 6` waits for Phase 5 `Reviewed`. Before approval,
> re-check §6 Q10: if the Phase 5 build or review changes a contract this spec reuses (`BookingDetail`,
> `BookingServiceLine`, `BookingEvents`, `canTransition`, `resolveBookingInputs`, `insertBooking`,
> `booking-status-badge.tsx`, `bookingStatusTone`), update §4 first.

## 1. Goal

A barber opens `/barber/calendar` and sees the day or week of bookings per staff member, coloured by status, and
confirms, completes, marks no-show or cancels (with a reason) from a side sheet. The change shows at once and rolls
back if the API refuses it. `/barber/bookings` lists every booking of the shop with date, status, staff and customer
search, paginated. The barber can add a walk-in that blocks the time for online customers. `/barber` becomes a real
dashboard: today's bookings, the next customer, pending requests, this week's count and the average rating. Every
route is limited to the barber's own shop.

## 2. Scope

| Task | Title | Pri | Needs | In scope? |
|---|---|---|---|---|
| 6.1 | Barber bookings API: list with filters; confirm, complete, no-show, cancel (with reason); status rules via `canTransition` | P1 | 5.3 | ✅ |
| 6.2 | `/barber/calendar`: day/week view per staff, colour by status, actions on click | P1 | 6.1 | ✅ |
| 6.3 | `/barber/bookings` table with filters and customer search | P1 | 6.1 | ✅ |
| 6.4 | Walk-in booking (blocks a slot, no customer account needed) | P2 | 6.1 | ✅ |
| 6.5 | `/barber` dashboard: today's bookings, next customer, this week count, average rating, status banner | P1 | 6.1 | ✅ |

No task is deferred. Every *Needs* points to Phase 5 or this phase.

**Out of scope for this phase:**
- Emails and in-app notifications on confirm and barber cancel (8.2, 8.3). Phase 6 adds a `confirmed` event to the
  no-op `BookingEvents` hook from Phase 5 and calls `cancelled` on barber cancel; Phase 8 fills them
- The optional `auto-no-show` job (ARCHITECTURE §10). Past bookings keep their status until the barber acts
- Barber reschedule (moving a customer's booking). FR-BOOK-06 gives reschedule to customers only. The barber cancels
  with a reason and the customer rebooks
- Editing a booking's services or price, refunds and payments
- Undoing a final status (`completed`, `cancelled`, `no_show`). `canTransition` keeps them final (§6 Q7)
- Earnings or revenue figures on the dashboard. The SRS dashboard lists none
- `/barber/reviews` and barber replies (Phase 7, task 7.3)
- Bulk actions on many bookings at once (§6 Q15)
- The Playwright E2E of the full flow (ARCHITECTURE §15). It is written when Phase 11 adds the `e2e/` suite. This
  phase covers the barber side with Supertest and Testing Library

## 3. Prerequisites

- MEMORY.md: **Phase 5 Review must be ✅ before `/build-phase 6`** (see the note under the header). Phase 6 reuses
  the Phase 5 booking module, slot engine, `BookingDetail` type, `BookingEvents` and the status badge
- Seed (1.4) already has past and future `pending`, `confirmed`, `completed` and `cancelled` bookings. Add to the
  seed: at least one `no_show`, one walk-in and two staff with bookings on the same day at `barber@demo.com`'s shop,
  so every colour and lane shows in the live check
- No new accounts, API keys or environment variables
- No database migration. `bookings.is_walk_in`, `walk_in_name`, nullable `customer_id`, the
  `bookings_walk_in_customer` check and `bookings_shop_starts_idx` exist since Phase 1
- No new npm dependencies. The calendar is a custom CSS grid (§6 Q5). The table is shadcn `Table` with server-side
  pagination (§6 Q6). Dates use `date-fns` and `date-fns-tz`, already installed

## 4. Task specifications

### Shared contracts (built in 6.1, used by every task)

**Module.** New `apps/api/src/modules/barber-bookings/` with `routes.ts`, `controller.ts`, `service.ts`,
`repository.ts`, `rules.ts` (pure), `dashboard-routes.ts`, `dashboard-service.ts`, `dashboard-repository.ts` and
tests. It is mounted on the existing barber router in `apps/api/src/app.ts`, which already runs
`authenticate, authorize('barber'), noStore`:

```ts
barber.use('/bookings', barberBookingRoutes({ events: deps.bookingEvents, now: deps.now }));
barber.use('/dashboard', barberDashboardRoutes({ now: deps.now }));
```

The shop always comes from `getOwnShop(db, req.user.id)` (`modules/shops/ownership.ts`). No route takes a shop id.
Customers and admins get 403 FORBIDDEN from `authorize('barber')`. A barber without a shop gets 404 `NO_SHOP`.

**Constants** (`packages/shared/src/booking/constants.ts`, Phase 6 block):

```ts
export const BARBER_ACTIONS_RATE_LIMIT = 60;        // status changes + walk-ins per minute per barber
export const BARBER_BOOKINGS_PAGE_LIMIT = 20;       // default page size of GET /barber/bookings
export const CALENDAR_MAX_BOOKINGS = 500;           // safety cap for one calendar range (7 days)
export const WALK_IN_STEP_MIN = 5;                  // walk-in start minutes must be a multiple of 5
export const WALK_IN_BACKDATE_MIN = 30;             // a walk-in may start up to 30 min in the past
export const BARBER_CANCEL_REASON_MIN = 3;
```

**Barber actions** (`apps/api/src/modules/barber-bookings/rules.ts`, pure, no db):

```ts
type BarberBookingAction = 'confirm' | 'complete' | 'no_show' | 'cancel';   // exported from packages/shared
const TARGET: Record<BarberBookingAction, BookingStatus> =
  { confirm: 'confirmed', complete: 'completed', no_show: 'no_show', cancel: 'cancelled' };

function barberActions(b: { status: BookingStatus; startsAt: Date }, now: Date): BarberBookingAction[];
function assertBarberAction(b: { status: BookingStatus; startsAt: Date }, action: BarberBookingAction, now: Date): void;
```

| Action | Status must allow it (`canTransition`) | Time rule | Time rule broken → |
|---|---|---|---|
| `confirm` | `pending → confirmed` | none (a past pending booking can still be confirmed, then completed) | — |
| `complete` | `confirmed → completed` | `now ≥ starts_at` | 409 `BOOKING_NOT_STARTED` |
| `no_show` | `confirmed → no_show` | `now ≥ starts_at` | 409 `BOOKING_NOT_STARTED` |
| `cancel` | `pending → cancelled` or `confirmed → cancelled` | `pending`: none (rejecting a request). `confirmed`: `now < starts_at` | 409 `CHANGE_WINDOW_CLOSED` ("This booking has started. Mark it completed or no-show") |

A status that does not allow the action → 409 `INVALID_BOOKING_STATUS` with `details: { status }`. The status is
checked first, then the time. `barberActions` returns exactly the actions that `assertBarberAction` accepts, so the
UI never shows a button the API refuses. Unlike customers, barbers have no 2-hour cutoff (FR-BOOK-06 "barbers can
cancel with a reason").

**Error codes** added to `ERROR_CODES` in `packages/shared/src/api.ts` (Phase 6 block):

| Code | Status | When |
|---|---|---|
| `BOOKING_NOT_STARTED` | 409 | Complete or no-show before `starts_at` |

Reused: `INVALID_BOOKING_STATUS`, `CHANGE_WINDOW_CLOSED`, `SLOT_TAKEN`, `SLOT_UNAVAILABLE`, `SERVICE_UNAVAILABLE`,
`STAFF_UNAVAILABLE` (Phase 5), and `NO_SHOP`, `NOT_OWNER`, `INVALID_SHOP_STATUS` (Phase 3).

**Shared Zod schemas** (new `packages/shared/src/schemas/barber-booking.ts`):

```ts
const statusList = z.string()
  .transform((s) => s.split(',').filter(Boolean))
  .pipe(z.array(bookingStatusSchema).min(1).max(BOOKING_STATUSES.length).refine(allUnique, 'Each status once'));

barberBookingsQuerySchema = z.object({
  from: isoDateSchema.optional(),                   // shop-local, inclusive
  to: isoDateSchema.optional(),                     // shop-local, inclusive
  status: statusList.optional(),                    // omitted = every status
  staffId: uuidSchema.optional(),
  q: z.string().trim().min(2, 'Type at least 2 characters').max(100).optional(),
  sort: z.enum(['starts_at', '-starts_at']).default('starts_at'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(BARBER_BOOKINGS_PAGE_LIMIT),
}).strict()
  .refine((v) => !v.from || !v.to || v.from <= v.to, { path: ['to'], message: 'End date is before start date' })
  .refine((v) => !v.from || !v.to || daysBetween(v.from, v.to) <= 366, { path: ['to'], message: 'Pick at most one year' });

barberCalendarQuerySchema = z.object({
  date: isoDateSchema,                              // any day; week view snaps to its Monday
  view: z.enum(['day', 'week']).default('day'),
}).strict();

barberCancelSchema = z.object({
  reason: z.string().trim()
    .min(BARBER_CANCEL_REASON_MIN, 'Tell the customer why (at least 3 characters)').max(500),
}).strict();

createWalkInSchema = z.object({
  serviceIds: serviceIdList,                        // from schemas/booking.ts (Phase 5)
  staffId: uuidSchema.nullable().default(null),     // null = first free staff
  startsAt: isoDateTimeSchema,
  walkInName: z.string().trim().max(100).optional(),
  note: z.string().trim().max(500).optional(),
}).strict();
```

Status actions take no body except cancel. `bookingIdParamsSchema` (Phase 5) validates `:id`.

**Response types** (new `packages/shared/src/types/barber-booking.ts`):

```ts
type BarberBookingCustomer = { name: string; phone: string | null; email: string };
type BarberBooking = {
  id: string; status: BookingStatus; startsAt: string; endsAt: string; totalPrice: number;
  staff: { id: string; name: string };
  services: BookingServiceLine[];
  customer: BarberBookingCustomer | null;           // null for a walk-in
  isWalkIn: boolean; walkInName: string | null;
  note: string | null;
  cancelReason: string | null; cancelledBy: BookingActor | null; cancelledAt: string | null;
  createdAt: string;
  actions: BarberBookingAction[];                   // barberActions(row, now), computed per request
};

type BarberCalendarDay = { date: string; isClosed: boolean; opensAt: string | null; closesAt: string | null };
type BarberCalendar = {
  timezone: string; view: 'day' | 'week'; from: string; to: string;   // shop-local dates, inclusive
  days: BarberCalendarDay[];                        // 1 or 7 rows
  staff: { id: string; name: string; photoUrl: string | null; isActive: boolean }[];
  timeOff: { id: string; staffId: string | null; startsAt: string; endsAt: string; reason: string | null }[];
  bookings: BarberBooking[];                        // every status, sorted by starts_at then staff name
};

type BarberDashboard = {
  timezone: string; today: string; shopStatus: ShopStatus;
  todayBookings: BarberBooking[];                   // starts today (shop-local), status ≠ cancelled, ascending
  nextCustomer: BarberBooking | null;
  counts: { today: number; pendingRequests: number; thisWeek: number };
  rating: { average: number; count: number };       // shops.avg_rating, shops.review_count
};
```

Never returned: password or token hashes, `customer_id`, reminder columns, or data of bookings at other shops.

**Booking events.** `BookingEvents` (`modules/bookings/events.ts`) gains `confirmed(b: BookingDetail)`. After commit
and through `emitSafely`, the barber service calls `confirmed` on confirm and `cancelled` on barber cancel. The
cancelled detail carries `cancelledBy: 'barber'` and the reason. Complete, no-show and every walk-in change emit
nothing, because complete and no-show need no message and walk-ins have no customer to notify. The no-op default
and the test spy get the new method.

**Repository additions** (`barber-bookings/repository.ts`). One select builds `BarberBooking` rows: `bookings`
joined to `staff` and left-joined to `users` on `customer_id` (name, phone and email only), with the Phase 5
`serviceLines` subquery. Every list query has `bookings.shop_id = :ownShopId` in its `WHERE`.
`setStatus(db, { id, shopId, from, to, change })` runs
`UPDATE bookings SET status = :to, … WHERE id = :id AND shop_id = :shopId AND status = :from RETURNING id`, so a
parallel customer cancel or a second barber tab is never overwritten.

**Time handling.** As in Phase 5: instants are UTC; shop-local dates and times use `shops.timezone` with
`fromZonedTime` / `formatInTimeZone`. A shop-local day is `dayRange(date, tz)` from `slot-engine.ts`. The week runs
Monday to Sunday (ISO week, `weekStartsOn: 1`) in the shop zone.

---

### Task 6.1 — Barber bookings API and status actions

**Requirements:** BUILDPLAN 6.1 · FR-BOOK-05, FR-BOOK-06 (barber cancel with reason), FR-BOOK-07 · SRS API
"Shop bookings" · ARCHITECTURE §5, §6 (ownership in service), §8 · NFR-02, NFR-12, NFR-16

**What to build:** the list, calendar, detail and four status routes of the barber bookings module.

**Files to create or change:**
- `apps/api/src/modules/barber-bookings/routes.ts`, `controller.ts`, `service.ts`, `repository.ts`, `rules.ts`,
  `rules.test.ts` (new)
- `apps/api/src/modules/barber-bookings/barber-bookings.db.test.ts`, `barber-actions.db.test.ts`,
  `barber-roles.db.test.ts` (new)
- `apps/api/src/app.ts`: mount on the barber router (shared contracts)
- `apps/api/src/modules/bookings/events.ts`: add `confirmed`
- `packages/shared/src/schemas/barber-booking.ts`, `types/barber-booking.ts` (new); `booking/constants.ts`;
  `api.ts` (`BOOKING_NOT_STARTED`); `index.ts` exports

**Database:** none. Reads use `bookings_shop_starts_idx`.

**API contract** (all on the barber router: `authenticate, authorize('barber'), noStore`):

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `GET /api/v1/barber/bookings` | barber (own shop) | query `barberBookingsQuerySchema` | 200 `{ data: BarberBooking[], meta: { page, limit, total } }` | 400 VALIDATION_ERROR, 401, 403 FORBIDDEN (customer, admin), 404 NO_SHOP |
| `GET /api/v1/barber/bookings/calendar` | barber (own shop) | query `barberCalendarQuerySchema` | 200 `BarberCalendar` | 400, 401, 403 (customer, admin), 404 NO_SHOP |
| `GET /api/v1/barber/bookings/:id` | barber (own shop) | params `bookingIdParamsSchema` | 200 `BarberBooking` | 400, 401, 403 FORBIDDEN (customer, admin), 403 NOT_OWNER (booking of another shop), 404 NOT_FOUND, 404 NO_SHOP |
| `POST /api/v1/barber/bookings/:id/confirm` | barber (own shop) | params only | 200 `BarberBooking` | 400, 401, 403 (customer, admin, NOT_OWNER), 404, 409 INVALID_BOOKING_STATUS, 429 |
| `POST /api/v1/barber/bookings/:id/complete` | barber (own shop) | params only | 200 `BarberBooking` | 400, 401, 403, 404, 409 INVALID_BOOKING_STATUS / BOOKING_NOT_STARTED, 429 |
| `POST /api/v1/barber/bookings/:id/no-show` | barber (own shop) | params only | 200 `BarberBooking` | 400, 401, 403, 404, 409 INVALID_BOOKING_STATUS / BOOKING_NOT_STARTED, 429 |
| `POST /api/v1/barber/bookings/:id/cancel` | barber (own shop) | `barberCancelSchema` | 200 `BarberBooking` | 400 VALIDATION_ERROR (no reason), 401, 403, 404, 409 INVALID_BOOKING_STATUS / CHANGE_WINDOW_CLOSED, 429 |

Routes are registered in this order: `/calendar`, `/walk-in` (6.4), then `/:id` and `/:id/*`. The four `POST` status
routes and walk-in share one per-user limiter of `BARBER_ACTIONS_RATE_LIMIT` per minute
(`createRateLimiter({ byUser: true })`).

**Business rules:**
1. Every handler first resolves the shop with `getOwnShop` (404 `NO_SHOP`). The barber may manage bookings whatever
   the shop status is (pending, approved, rejected or suspended), because existing customers still need answers
2. Single booking: load by id with no shop filter. Unknown id → 404 "Booking not found". Found with
   `shop_id ≠ own shop` → 403 `NOT_OWNER` (`notOwner()`, Phase 3 helper). This check lives in the service
   (ARCHITECTURE §6)
3. **List.** `from` and `to` are shop-local dates, turned into `[dayRange(from).start, dayRange(to).end)`. Filters
   combine with `AND`. `q` matches, case-insensitive and as a substring, any of `users.name`, `users.email`,
   `users.phone` or `bookings.walk_in_name`. LIKE wildcards (`%`, `_`, `\`) in `q` are escaped. Sort is `starts_at`
   then `id`, for a stable order. `total` counts the same `WHERE`
4. **Calendar.** `view=day` covers `date`. `view=week` covers the Monday to Sunday week that holds `date`. It returns
   every booking of the shop overlapping the range in every status, the shop hours for each day, time off
   overlapping the range, and staff. Staff are all active staff plus inactive staff with a booking in the range, in
   staff `created_at` order. Bookings beyond `CALENDAR_MAX_BOOKINGS` are cut and logged (`calendar_truncated`, shop
   id only). At most 4 queries: shop with hours, staff, time off, bookings
5. **Status change** (`changeStatus(userId, id, action, body?)`): load and check ownership (rule 2), then
   `assertBarberAction`. One transaction runs `setStatus` with `from = current status`. Zero rows updated → re-read
   and answer 409 `INVALID_BOOKING_STATUS` with the new status in `details`, so the UI can show what happened
6. Cancel sets `status = 'cancelled'`, `cancelled_by = 'barber'`, `cancelled_at = now` and
   `cancel_reason = reason`. The freed time shows again in `GET /shops/:id/slots`, because the exclusion constraint
   and the engine only count `pending` and `confirmed`
7. Confirm, complete and no-show set `status` and `updated_at` only
8. After commit, for bookings with a customer: `events.confirmed` on confirm, `events.cancelled` on cancel, through
   `emitSafely`. Logs carry booking id, shop id, action and new status only. Never the note, the reason or customer data
9. Responses are `BarberBooking` with `actions` recomputed after the change. A final status returns `[]`

**Edge cases:** a customer cancels while the barber confirms (the guarded update makes one of them 409); a booking
of a deactivated staff member still shows and can be acted on; a walk-in has `customer: null` and is still found by
`q` through `walk_in_name`; `from` equal to `to` lists one day; a `q` of `50%` matches the literal text.

**Tests:**
- `rules.test.ts` (unit): `pending before start allows confirm and cancel`, `pending after start allows confirm and
  cancel`, `confirmed before start allows cancel only`, `confirmed after start allows complete and no_show`,
  `final statuses have no actions`, `assertBarberAction throws BOOKING_NOT_STARTED for complete before start`,
  `throws CHANGE_WINDOW_CLOSED for cancelling a started confirmed booking`, `throws INVALID_BOOKING_STATUS before
  checking time`, `barberActions agrees with assertBarberAction` (table over 5 statuses × 4 actions × before and
  after start)
- `barber-bookings.db.test.ts`: `lists only own shop bookings`, `filters by from and to in the shop time zone`
  (a booking at 00:30 PKT belongs to that local date), `filters by several statuses`, `filters by staff`,
  `q matches customer name, email, phone and walk-in name`, `q escapes LIKE wildcards`, `sorts descending`,
  `paginates with total`, `400 when to is before from`, `400 for an unknown status`, `400 for a one-letter q`,
  `calendar day returns hours, staff, time off and bookings of that day`, `calendar week starts on Monday`,
  `calendar includes an inactive staff member only when they have a booking`, `never returns password_hash or
  customer_id`, `404 NO_SHOP for a barber without a shop`
- `barber-actions.db.test.ts`: `confirms a pending booking`, `confirm calls events.confirmed after commit`,
  `completes a started confirmed booking`, `409 BOOKING_NOT_STARTED completing a future booking`, `marks no-show`,
  `cancels with reason, sets cancelled_by barber, and frees the slot in GET /shops/:id/slots`,
  `400 cancel without reason`, `409 INVALID_BOOKING_STATUS confirming a completed booking`,
  `409 CHANGE_WINDOW_CLOSED cancelling a started confirmed booking`, `barber may cancel a pending booking after its
  start`, `parallel customer cancel and barber confirm: exactly one succeeds`, `event error does not fail the
  request`, `walk-in actions emit no events`
- `barber-roles.db.test.ts`, table-driven over **every** `/barber/bookings*` and `/barber/dashboard` route: 401
  without a cookie, 403 for customer, 403 for admin, 403 `NOT_OWNER` for a booking id of another barber's shop
  (routes that take an id), 404 for an unknown id

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: 403 for other shops' bookings, tested on every route that takes a booking id
- [ ] Every status change goes through `canTransition` and the guarded update
- [ ] Customer cancel (Phase 5) and barber actions cannot overwrite each other (tested)
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 6.2 — `/barber/calendar`

**Requirements:** BUILDPLAN 6.2 · FR-BOOK-07 · SRS page `/barber/calendar` · ARCHITECTURE §12 · NFR-10, NFR-11, NFR-14

**What to build:** a day and week calendar per staff member, with a side sheet for booking details and actions.

**Files to create or change:**
- `apps/web/src/app/barber/(dashboard)/calendar/page.tsx` (metadata title "Calendar"), `loading.tsx` (new)
- `apps/web/src/components/barber/calendar/booking-calendar.tsx` (client, owns URL state), `calendar-toolbar.tsx`,
  `day-grid.tsx`, `week-grid.tsx`, `time-axis.tsx`, `booking-block.tsx`, `agenda-list.tsx` (new)
- `apps/web/src/components/barber/bookings/booking-sheet.tsx`, `booking-action-buttons.tsx`,
  `barber-cancel-dialog.tsx`, `no-show-dialog.tsx` (new, shared with 6.3 and 6.5)
- `apps/web/src/lib/calendar-layout.ts` + `calendar-layout.test.ts` (new, pure)
- `apps/web/src/lib/queries/barber-bookings.ts` (new): `useBarberCalendar(date, view)`, `useBarberBookings(filters)`,
  `useBarberBooking(id)`, `useBarberBookingAction()`, `useCreateWalkIn()`, `useBarberDashboard()`
- `apps/web/src/components/barber/barber-sidebar.tsx`: add **Calendar** (`CalendarDays`) and **Bookings**
  (`ClipboardList`) after Dashboard; update `barber-sidebar.test.tsx`

**URL state:** `?view=day|week&date=YYYY-MM-DD&staff=<id|all>&cancelled=1`. Defaults: `day`, today in the shop zone,
`all`, cancelled hidden. Toolbar changes use `router.replace`, so Back leaves the page instead of stepping through dates.

**Layout** (ui-ux-pro-max *Booking & Appointment* pattern, Soft UI Evolution; tokens from `CLAUDE.md` §5 only):
- `CalendarToolbar` (wraps on small screens): **Previous** and **Next** icon buttons (`ChevronLeft`/`ChevronRight`
  with `aria-label` "Previous day" or "Next week"), **Today**, the range label ("Thu 21 Nov 2026" or "18 – 24 Nov
  2026", `aria-live="polite"`), a native `<input type="date">` labelled "Go to date", a `ToggleGroup` Day | Week, a
  staff `NativeSelect` (All staff, then each staff member), a `Switch` "Show cancelled", and **Add walk-in**
  (`bg-brand text-brand-foreground`, `Plus` icon, 6.4)
- **Day view ≥ 768 px** (`DayGrid`): a sticky `TimeAxis` column with hour labels and one column per staff member
  (header: avatar and name). With "All staff" and more than three staff the grid scrolls sideways inside its own
  `overflow-x-auto` container (columns `min-w-44`), never the page. One hour is 96 px (24 px per 15 minutes). Rows
  run from the earliest opening to the latest closing in the range, widened to cover any booking outside hours
  (walk-ins). A fully closed range shows 09:00–21:00 with a "Closed" overlay. Closed hours are `bg-muted`. Time off
  is `bg-muted` with a diagonal stripe pattern, a "Time off" label and its reason. A "now" line (`bg-brand`, 2 px,
  with a dot) marks the current time on today's column. On open the grid scrolls to one hour before now (today) or
  to opening time
- **Week view ≥ 768 px** (`WeekGrid`): seven day columns on the same time axis. With "All staff" each block shows
  the staff member's initials in a small chip. Closed days are greyed with "Closed"
- **Below 768 px** (`AgendaList`): no grid. Day view lists the day's bookings in time order as cards (time range,
  customer or "Walk-in", services, staff, status badge). Week view shows seven day sections with sticky day headings
  and "No bookings" for empty days (ui-ux-pro-max *Table handling*: card layout on mobile)
- `BookingBlock` (grid): absolute position from `calendar-layout.ts`, `rounded-lg shadow-sm`, hover `shadow-md`,
  `transition-shadow duration-200`, a real `<button>` with `cursor-pointer` and a `focus-visible` ring. Colour from
  `bookingStatusTone` (Phase 5): pending `bg-warning`, confirmed `bg-info`, completed `bg-success`, cancelled
  `bg-cancelled` with the time struck through, no-show `bg-destructive`, each with its foreground token. Content,
  cut to fit the height: time range (`tabular-nums`), status icon, customer name or "Walk-in · <name>" with a
  `Footprints` icon, services. Blocks shorter than 30 minutes show time and name on one line. Accessible name:
  "10:30 AM to 11:15 AM, Ali Khan, Haircut and beard, Confirmed"
- `calendar-layout.ts`: `layoutColumn(bookings, gridStart, pxPerMinute)` → `{ id, top, height, lane, lanes }[]`.
  Overlapping blocks in one column (only possible with cancelled or no-show rows, or "All staff" in week view) split
  the width into lanes. Also `weekDays(date)`, `gridBounds(days, bookings, tz)` and `minutesSinceMidnight(iso, tz)`
- **`BookingSheet`** (`Sheet`, right side ≥ 768 px, bottom below; focus moves into it, Esc closes, focus returns to
  the block): status badge, date and time in the shop zone, staff, customer name, phone as a `tel:` link, email as a
  `mailto:` link (or "Walk-in" with the name), services with prices and the total (`tabular-nums`), note, and for
  cancelled bookings who cancelled, when and why. `BookingActionButtons` shows only the booking's `actions`:
  **Confirm** (`bg-primary`), **Mark completed** (`bg-success text-success-foreground`, `CheckCheck`), **No-show**
  (outline destructive, `UserX`, opens `NoShowDialog`) and **Cancel booking** (destructive, opens
  `BarberCancelDialog`). With no actions it shows a muted line naming the final status
- `BarberCancelDialog` (`AlertDialog`): "Cancel this booking?", customer and time, a required reason `Textarea`
  (React Hook Form + `barberCancelSchema`, counter out of 500, error under the field), the line "The customer sees
  this reason", and buttons **Keep booking** (initial focus) and **Cancel booking**. `NoShowDialog`: "Mark as
  no-show?" with **Back** (initial focus) and **Mark no-show**. Confirm and complete need no dialog (§6 Q7)

**Behaviour:**
1. **Optimistic actions** (BUILDPLAN *Done when*). `useBarberBookingAction` `onMutate` cancels in-flight
   `['barber','calendar']`, `['barber','bookings']` and `['barber','dashboard']` queries, snapshots them, and patches
   the booking everywhere: new status, `actions: []`, and a pending flag that shows a small spinner on the block and
   disables its buttons. `onError` restores the snapshots and toasts the API message (409 `INVALID_BOOKING_STATUS` →
   "This booking was changed elsewhere. Showing the latest."). `onSuccess` writes the returned `BarberBooking` into
   the caches and toasts "Booking confirmed", "Marked completed", "Marked no-show" or "Booking cancelled".
   `onSettled` invalidates the three keys
2. The calendar refetches every 60 s and on window focus, so new online bookings appear without a reload
3. Cancelled bookings are hidden unless "Show cancelled" is on. Hidden ones take no lane
4. Clicking an empty 15-minute cell in the day grid opens the walk-in dialog (6.4) with that staff and time. The
   toolbar button is the keyboard path, so empty cells are not tab stops
5. All positions and labels use the shop time zone. When the browser zone differs, the toolbar shows "Times in PKT"

**States:** loading (`loading.tsx` and a grid skeleton with staff header placeholders); error (alert with Retry);
empty (the grid still renders with hours, plus an inline note "No bookings on Thu 21 Nov"); a failed background
refetch keeps the last data and shows a small "Couldn't refresh" note with Retry.

**Accessibility:** blocks are buttons in time order, so Tab follows the day. Status always has a label and an icon,
never colour alone. The range label is a polite live region. `prefers-reduced-motion` removes the sheet slide and
the smooth scroll. Every button and select is at least 44 px tall.

**Tests:**
- `calendar-layout.test.ts`: `top and height come from shop-local minutes`, `two overlapping blocks get two lanes`,
  `a block ending where the next starts shares no lane`, `weekDays starts on Monday`, `gridBounds widens to a walk-in
  outside hours`, `gridBounds falls back to 09:00–21:00 when closed`
- `booking-calendar.test.tsx` (Testing Library, mocked queries): `day view renders one column per staff`,
  `hides cancelled until the switch is on`, `staff filter shows one column`, `below 768 px renders the agenda list`
- `booking-sheet.test.tsx`: `shows only allowed actions`, `confirm updates the badge before the request resolves`,
  `rolls back and toasts on 409`, `cancel needs a reason`, `walk-in shows the name and no contact links`
- Live check (Chrome, local dev, `barber@demo.com`): confirm a pending booking, complete a started one, cancel with
  a reason and see the slot return on the public booking page; widths 360, 768, 1024, 1440; dark mode

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: actions update instantly (optimistic) and roll back on error (tested)
- [ ] Day and week views per staff, coloured by status with label and icon
- [ ] Works at 360, 768, 1024 and 1440 px with no page-level horizontal scroll
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 6.3 — `/barber/bookings`

**Requirements:** BUILDPLAN 6.3 · SRS page `/barber/bookings` ("Filter by date and status, search by customer") ·
ARCHITECTURE §5 (lists), §12

**What to build:** a filterable, searchable, paginated list of every booking of the shop.

**Files to create or change:**
- `apps/web/src/app/barber/(dashboard)/bookings/page.tsx` (metadata title "Bookings"), `loading.tsx` (new)
- `apps/web/src/components/barber/bookings/barber-bookings.tsx` (client, URL state), `bookings-filters.tsx`,
  `bookings-table.tsx`, `booking-list-card.tsx`, `booking-row-actions.tsx` (new)
- `apps/web/src/lib/barber-bookings-filters.ts` + test (new, pure): `parseFilters(searchParams, today)`,
  `presetRange(preset, today)`, `filtersToQuery(filters)`

**URL state:** `?preset=upcoming|today|past|all|custom&from=&to=&status=a,b&staff=&q=&page=`. Presets: *Upcoming*
(default, `from = today`, ascending), *Today*, *Past* (`to = yesterday`, descending), *All* (descending), *Custom*
(shows two native date inputs). Any filter change resets `page` to 1.

**UI:**
- Header "Bookings" with an **Add walk-in** button (6.4)
- `BookingsFilters`: preset `ToggleGroup` (single); status `ToggleGroup` (multiple; each chip has the status icon and
  label); staff `NativeSelect`; and a search `Input` with a `Search` icon, a visually hidden label "Search customer"
  and the placeholder "Name, phone or email". Search is debounced 300 ms, active from 2 characters, and has a clear
  button (`X`, `aria-label` "Clear search"). **Clear filters** appears when anything differs from the default.
  Filters stack at 360 px
- **≥ 768 px:** shadcn `Table` (`TableHeader`, `TableBody`, semantic headers) in an `overflow-x-auto` card. Columns:
  *Date & time* (date and time on two lines, `tabular-nums`), *Customer* (name and phone; walk-ins show "Walk-in"
  with `Footprints` and the name), *Services* (comma list, truncated with a tooltip), *Barber*, *Total* (right
  aligned, `tabular-nums`, PKR), *Status* (badge), and an actions cell. The actions cell is a `DropdownMenu` button
  with `aria-label` "Actions for Ali Khan, 21 Nov 10:30 AM", holding **View details** (opens `BookingSheet`) and
  the allowed actions. Rows have a hover surface (`hover:bg-accent`)
- **< 768 px:** a `BookingListCard` per booking with the same data, a **Details** button and the first allowed
  action. Every action is at least 44 px
- Footer: "Showing 21–40 of 87 bookings" and `ResultsPagination` (`components/search/results-pagination.tsx`)
- Actions use the same `useBarberBookingAction`, dialogs and optimistic rules as 6.2. A row whose new status no
  longer matches the status filter stays visible until the next refetch, so the list does not jump under the pointer

**States:** loading (table skeleton with 8 rows); empty with filters ("No bookings match these filters" and **Clear
filters**); empty shop ("No bookings yet. Share your shop page to get your first booking", with a link to the public
page when approved); error (alert with Retry). A search shorter than 2 characters shows a hint and sends no request.

**Tests:**
- `barber-bookings-filters.test.ts`: `upcoming starts today ascending`, `past ends yesterday descending`,
  `custom keeps from and to`, `drops an invalid status`, `filter change resets page`
- `barber-bookings.test.tsx`: `renders a table at desktop width and cards below 768 px`, `search waits for 2
  characters and debounces`, `status chips update the URL`, `empty state offers Clear filters`, `walk-in row shows
  the walk-in label`, `row actions list only allowed actions`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: paginated (server-side; `meta.total` drives the pager)
- [ ] Filters by date range, status and staff, and searches customers by name, phone or email
- [ ] Filters survive a reload and can be shared through the URL
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 6.4 — Walk-in booking (P2)

**Requirements:** BUILDPLAN 6.4 · FR-BOOK-08 · ARCHITECTURE §7 (`walk_in_name`), §8

**What to build:** a barber-only route and dialog that create a confirmed booking with no customer account.

**Files to create or change:**
- `apps/api/src/modules/barber-bookings/routes.ts`, `service.ts` (`createWalkIn`), `walk-in.db.test.ts` (new test)
- `apps/api/src/modules/availability/slot-engine.ts`: pure `checkWalkIn(input)`, tested in `slot-engine.test.ts`
- `apps/api/src/modules/availability/slots-repository.ts`: `loadOwnShopForSlots(db, shopId)`, the same `SlotShop`
  shape as `loadShopForSlots` without the public filter
- `apps/api/src/modules/bookings/repository.ts`: `insertBooking` accepts `customerId: null`, `isWalkIn` and `walkInName`
- `apps/web/src/components/barber/bookings/walk-in-dialog.tsx` + test (new)

**Database:** none. Writes `bookings` (`customer_id NULL`, `is_walk_in = true`, `walk_in_name`) and `booking_services`.

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `POST /api/v1/barber/bookings/walk-in` | barber (own shop) | `createWalkInSchema` | 201 `BarberBooking` | 400 VALIDATION_ERROR / SERVICE_UNAVAILABLE / STAFF_UNAVAILABLE, 401, 403 FORBIDDEN (customer, admin), 404 NO_SHOP, 409 INVALID_SHOP_STATUS / SLOT_UNAVAILABLE / SLOT_TAKEN, 429 |

A service or staff id of another shop answers 400 `SERVICE_UNAVAILABLE` or `STAFF_UNAVAILABLE`, as on the customer
route, so a barber cannot learn whether an id exists elsewhere.

**Business rules:**
1. Shop = `getOwnShop`. Its status must be `approved`, else 409 `INVALID_SHOP_STATUS` ("Walk-ins open once your shop
   is approved"). `loadOwnShopForSlots` supplies timezone, hours and `maxDaysAhead`
2. `resolveBookingInputs(db, shop.id, serviceIds, staffId)` (Phase 5): active services of this shop and staff who
   offer them all
3. `startsAt` rules, each a 409 `SLOT_UNAVAILABLE` with its own message: minutes a multiple of `WALK_IN_STEP_MIN`
   with zero seconds; not earlier than `now − WALK_IN_BACKDATE_MIN`; shop-local date no later than today +
   `maxDaysAhead`. `min_notice_min` does **not** apply, because the customer is in the shop or on the phone
4. `checkWalkIn({ start, end, date, timezone, hours, staffIds, timeOff, busy })` (pure). `[start, end)` must lie inside
   that day's opening window (else `'outside_hours'`) and must not overlap shop-wide time off (else `'time_off'`).
   It returns the staff who have no time off and no busy range overlapping, in input order. No free staff because of
   bookings → 409 `SLOT_TAKEN`. Any other reason → 409 `SLOT_UNAVAILABLE`
5. One transaction. For each free staff in order, insert inside a savepoint (`tx.transaction`). `23P01` → try the
   next. When all fail, or the given staff fails → 409 `SLOT_TAKEN`. Row: `status = 'confirmed'`,
   `customer_id = NULL`, `is_walk_in = true`, `walk_in_name` (trimmed, null when empty), `note`,
   `total_price = sumServices(...)`, and `booking_services` with name, price and duration copied
6. Customer limits (`BOOKING_LIMIT`, `BOOKING_OVERLAP`) do not apply, because they are per customer. No events
7. The new row blocks that staff in `GET /shops/:id/slots` and in `POST /bookings`, because both count every
   `pending` and `confirmed` booking (BUILDPLAN *Done when*)
8. Later actions on a walk-in follow the same rules as any booking (6.1). Cancel still needs a reason

**UI** (`WalkInDialog`: a `Dialog` from 768 px, a full-height bottom `Sheet` below):
- Fields: services (checkbox list, at least one, with duration and price); barber (`NativeSelect`: "First free
  barber" and each staff member offering all chosen services); date (native date input, default today); start time
  (native `<input type="time" step="300">`, default the next 5-minute mark, or the clicked cell from the calendar);
  customer name (optional, shown as "Walk-in" when empty); note (optional, counter out of 500)
- A live summary line: "45 min · PKR 1,500 · ends 3:45 PM" (`tabular-nums`)
- **Add walk-in** (`bg-brand`) shows a spinner and stays disabled while saving. 409 `SLOT_TAKEN` → inline alert
  "That barber is busy then. Pick another time or barber", and the dialog stays open. 409 `SLOT_UNAVAILABLE` → the
  server message under the time field. Success → toast "Walk-in added", close, and invalidate the calendar,
  bookings and dashboard queries
- Opened from the calendar toolbar, an empty calendar cell and the bookings page header. For a shop that is not
  approved the button is disabled with a tooltip "Available once your shop is approved"

**Edge cases:** a walk-in that started 10 minutes ago; a walk-in across closing time (refused); a walk-in at the same
time as a cancelled booking (allowed); two staff with one busy and "First free barber" picks the free one.

**Tests:**
- `slot-engine.test.ts`: `checkWalkIn accepts an off-grid 5-minute start inside hours`, `refuses a range past
  closing`, `refuses shop-wide time off`, `staff time off removes only that staff`, `busy staff is not free`,
  `a booking ending at the start does not block`
- `walk-in.db.test.ts`: `creates a confirmed walk-in with no customer`, `copies service prices`, `the walk-in removes
  the slot from GET /shops/:id/slots`, `a customer POST /bookings on that slot gets 409 SLOT_TAKEN`, `first free
  barber picks the free staff`, `409 SLOT_TAKEN when the given staff is busy`, `409 SLOT_UNAVAILABLE outside hours,
  in time off, 31 minutes in the past, on a 7-minute start, beyond max days`, `allows a start inside min notice`,
  `400 for a service of another shop`, `409 INVALID_SHOP_STATUS for a pending shop`, `403 for customer and admin`,
  `emits no events`
- `walk-in-dialog.test.tsx`: `defaults to the next 5-minute mark`, `prefills staff and time from a calendar cell`,
  `filters barbers by chosen services`, `keeps the dialog open on 409`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: a walk-in removes the slot from public availability (tested through the slots endpoint)
- [ ] No customer account is created or needed
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 6.5 — `/barber` dashboard

**Requirements:** BUILDPLAN 6.5 · SRS page `/barber` ("Today's bookings, next customer, bookings this week, average
rating, approval status banner") · ARCHITECTURE §12

**What to build:** a dashboard endpoint and page that replace the Phase 3 placeholder.

**Files to create or change:**
- `apps/api/src/modules/barber-bookings/dashboard-routes.ts`, `dashboard-service.ts`, `dashboard-repository.ts`,
  `dashboard.db.test.ts` (new)
- `apps/web/src/components/barber/dashboard-views.tsx`: replace `DashboardHomeView`
- `apps/web/src/components/barber/dashboard/stat-card.tsx`, `next-customer-card.tsx`, `today-schedule.tsx` (new)
- `apps/web/src/app/barber/(dashboard)/loading.tsx` (new, dashboard skeleton)

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `GET /api/v1/barber/dashboard` | barber (own shop) | none | 200 `BarberDashboard` | 401, 403 FORBIDDEN (customer, admin), 404 NO_SHOP |

**Business rules** (all dates shop-local; `now` injected):
1. `todayBookings`: bookings of the shop starting today with status `pending`, `confirmed`, `completed` or
   `no_show`, ascending, with `actions`
2. `nextCustomer`: the first booking with status `pending` or `confirmed` and `ends_at > now`, ordered by
   `starts_at`. It can be in progress or on a later day. Null when none
3. `counts.today` = `todayBookings.length`. `counts.pendingRequests` = bookings with status `pending` and
   `starts_at ≥ now`. `counts.thisWeek` = bookings starting from Monday 00:00 to the next Monday 00:00 of the current
   week, with status ≠ `cancelled`, walk-ins included
4. `rating` = `shops.avg_rating` and `shops.review_count` (zero until Phase 7 writes reviews)
5. `shopStatus` = `shops.status`. The route works for every status. A shop that is not approved simply has zeros
6. At most 3 queries: the shop row; today's bookings and the next customer (two parallel selects); the counts (one
   `count(*) FILTER (WHERE …)` query)

**UI:**
- The approval status banner already renders on every barber page from `BarberShell` (Phase 3,
  `shop-status-banner.tsx`). The dashboard keeps it. For a shop that is not approved, its empty states add the line
  "Bookings appear here once your shop is approved"
- Header: "Welcome, <shop name>" (Playfair Display) and today's date in the shop zone
- Stat cards (`StatCard`, `rounded-xl shadow-sm`, icon, label and a large `tabular-nums` number): *Today's bookings*
  (`CalendarCheck`, links to the calendar day view), *Pending requests* (`Hourglass` in `text-warning`, links to
  `/barber/bookings?preset=upcoming&status=pending`), *This week* (`CalendarRange`) and *Average rating* (`Star` in
  `text-brand`, "4.6" and "23 reviews", or "No reviews yet"). Grid: 2 columns at 360 px, 4 from 1024 px. Linked cards
  are whole-card links with hover `shadow-md` and a focus ring
- `NextCustomerCard`: customer name or "Walk-in", time range, relative time ("in 25 min", "now", "tomorrow 10:30
  AM"), services, barber, status badge, phone link and `BookingActionButtons`. Empty: "No upcoming bookings"
- `TodaySchedule`: today's bookings as a compact list (time, name, services, staff, badge). Each opens
  `BookingSheet`. Header link **Open calendar**. Empty: "No bookings today"
- Refetches every 60 s and on focus. Actions are optimistic through the shared hook, and the counts refetch on settle

**States:** loading (skeleton cards and list); error (alert with Retry); empty as above.

**Tests:**
- `dashboard.db.test.ts` (*Numbers match DB*): seed a shop with bookings across statuses on today, yesterday, this
  week and next week, plus a walk-in and one booking in progress. Compare every count with an independent raw SQL
  count. Also `nextCustomer is the in-progress booking`, `today excludes cancelled`, `this week starts Monday in the
  shop zone` (with `now` on Sunday 23:30 PKT, still Sunday locally), `rating mirrors the shop columns`, `a pending
  shop returns zeros`, `never returns another shop's bookings`
- `dashboard-views.test.tsx`: `shows the four stats`, `pending card links to filtered bookings`, `no reviews yet
  text`, `next customer empty state`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: numbers match DB (tested against raw SQL)
- [ ] Shows today's bookings, next customer, this week count, average rating and the status banner
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

## 5. Implementation order

One commit per task, `feat(<area>): 6.x <short title>` (areas: `barber-bookings`, `web`).

1. **6.1** rules, schemas, types, list, calendar, detail and status routes, events and role tests. Everything else
   reads this API
2. **6.4** walk-in API and dialog. Built before the calendar UI so the calendar's empty-cell click and the seed
   walk-in have a real route. The dialog is finished here and wired into the calendar in 6.2
3. **6.2** calendar, booking sheet, dialogs, optimistic hook and sidebar links
4. **6.3** bookings list, which reuses the sheet, dialogs and hook
5. **6.5** dashboard API and page, which reuse the sheet and action buttons
6. Seed additions (no-show, walk-in, two staff on one day), live checks in Chrome (§7), then `/review-phase 6`

Commit titles keep the BUILDPLAN numbers even though 6.4 is built second.

## 6. Risks and open questions

| # | Question or risk | Proposed answer | Needs human? |
|---|---|---|---|
| 1 | What customer data may the barber see? | Name, phone and email, only for bookings at their own shop, so they can contact the customer about a change. Nothing else from `users` | Yes |
| 2 | Barber action time rules | Confirm any time while pending. Complete and no-show only after the start. Cancel a pending booking any time; cancel a confirmed one only before it starts. No 2-hour cutoff for barbers | Yes |
| 3 | A pending booking whose time has passed | No direct `pending → completed` or `pending → no_show`; ARCHITECTURE §8 keeps the table. The barber confirms then completes, or cancels with a reason. The dashboard's pending count only counts future ones | Yes |
| 4 | Walk-in rules | Approved shops only. Any 5-minute start inside opening hours and outside time off, from 30 min in the past up to `maxDaysAhead` ahead, so it also covers phone bookings. Min notice ignored. Always `confirmed` | Yes |
| 5 | Calendar library | A custom CSS grid. FullCalendar's per-staff "resource" views are a paid add-on, and free libraries add weight for two simple views | No |
| 6 | Data table library | shadcn `Table` with server-side filtering and pagination. TanStack Table, which ui-ux-pro-max suggests for complex tables, is not needed when the server sorts and pages | No |
| 7 | A mistaken "completed" or "no-show" | Complete is one click because it is the common action. No-show and cancel ask first. Final statuses cannot be undone in v1, as `canTransition` says. An undo window can come later | Yes |
| 8 | "Bookings this week" definition | Monday to Sunday in the shop zone, every status except `cancelled`, walk-ins included | Yes |
| 9 | Barber cancel reason | Required, 3–500 characters, shown to the customer (FR-BOOK-06 "with a reason"). Also required for walk-ins | No |
| 10 | Phase 5 is still being built, so its contracts may change | This spec reuses `BookingDetail`, `BookingEvents`, `canTransition`, `resolveBookingInputs`, `insertBooking`, `booking-status-badge.tsx` and `bookingStatusTone`. Re-check §4 after the Phase 5 review and before approval. **Resolved 2026-11-23:** Phase 5 Reviewed (`de321aa`). Every reused contract exists as specified; `insertBooking` still takes a required `customerId`, which 6.4 already plans to widen. Phase 5 did not add shadcn `tabs` (prerequisite removed) | No |
| 11 | Notifications | Add `confirmed` to `BookingEvents`. Call `confirmed` and `cancelled` after commit. Complete, no-show and walk-ins emit nothing. Phase 8 fills them | No |
| 12 | Inactive staff in the calendar | Shown only when they have a booking in the range, labelled "(inactive)", so old bookings stay visible | No |
| 13 | Customer search speed at NFR-05 scale | `ILIKE` on joined user columns, always filtered by `shop_id` first (`bookings_shop_starts_idx`). Fine for seed data. Revisit with a trigram index in Phase 11 if the 300 ms target fails | No |
| 14 | Who runs the live checks (four widths, dark mode, optimistic actions, a walk-in blocking a public slot)? | Claude in Chrome on local dev with `barber@demo.com` and `customer@demo.com`, as in Phases 4 and 5 | Yes |
| 15 | Bulk actions (ui-ux-pro-max *Bulk actions*, low severity) | Not in v1. Bookings are handled one at a time, and a barber's day has few rows | No |
| 16 | ARCHITECTURE updates | Add the barber action rules, `BOOKING_NOT_STARTED` and the walk-in rules to §8 during the build, and log them in MEMORY.md | No |

## 7. Phase verification checklist

- [ ] Every in-scope task meets its acceptance criteria
- [ ] BUILDPLAN *Definition of done* holds for every task (loading, empty and error states; 360 px; 403 tests)
- [ ] Every `/barber/bookings*` and `/barber/dashboard` route has a 401 test, a customer 403 test and an admin 403
      test, and every route that takes an id has an another-shop 403 test
- [ ] Live check. As `barber@demo.com`: confirm a pending booking in the calendar (the badge changes at once),
      complete a started one, mark a no-show, cancel with a reason. As `customer@demo.com`: see the reason in My
      bookings and the freed slot on the booking page. Add a walk-in and see that slot vanish publicly. Filter and
      search the bookings list. Check that dashboard numbers match the calendar. Widths 360, 768, 1024 and 1440 px;
      dark mode
- [ ] M2 reached: search, booking and barber booking management work end to end; MEMORY.md *Milestones* updated
- [ ] ARCHITECTURE §8 updated and logged in MEMORY.md *Decisions log*
- [ ] MEMORY.md tracker, pipeline and session log updated
- [ ] No secrets committed. No new env vars

## 8. Implementation notes

<!-- Filled by /build-phase: deviations from this spec, with reasons. -->

**6.1**
- `loadOwnShopForSlots` (planned for 6.4) shipped in 6.1, because the calendar needs the shop hours. It shares one
  select with `loadShopForSlots`. Building it exposed a latent bug: with a single-table `FROM`, Drizzle renders
  `${shops.id}` unqualified, so the hours subquery bound `h.shop_id = h.id` and every day looked closed. The shop id is
  now written as `"shops"."id"` (the public query was only correct because of its join)
- `serviceLines` and a new `toServiceLines` are exported from `bookings/repository.ts` and reused, so both modules
  build service lines the same way
- A status change is one guarded `UPDATE … WHERE status = :from`, which is atomic on its own, so it runs without an
  explicit `BEGIN`
- The spec's test "parallel customer cancel and barber confirm: exactly one succeeds" cannot hold: a customer may cancel
  a confirmed booking, so when the confirm lands first both requests succeed (confirm, then cancel). Two tests replace
  it: two parallel **barber** actions on one pending booking give exactly one 200 and one 409; a parallel customer
  cancel and barber confirm always end `cancelled`, and a losing confirm gets 409 with `details.status = 'cancelled'`
- The calendar runs 5 queries in 4 sequential round trips, one more than rule 4's "at most 4": `getOwnShop` (status
  and id), `loadOwnShopForSlots` (hours), then bookings and time off in parallel, then staff (it needs the booked staff
  ids for inactive members). `createWalkIn` also loads the shop twice. Merging the two shop lookups is left as a review
  note (phase 6 review, Low)
- Unrelated fix: the Phase 4 test `hours-table.test.tsx` "lists monday first" failed on Mondays (the row gains a
  "Today" label). It now pins a Wednesday with fake timers

**6.4**
- The 5-minute rule is checked on UTC minutes and seconds. Every IANA zone offset is a multiple of 5 minutes (including
  +05:45), so this is the same as checking shop-local minutes
- `resolveBookingInputs` runs before the time rules, so an unknown service answers 400 even when the time is also bad
- `lib/queries/barber-bookings.ts` (every barber booking hook, including the optimistic action hook used by 6.2) shipped
  with 6.4, because the dialog needs `useCreateWalkIn`. `useBarberBooking(id)` was not built: the sheet reads the booking
  from the calendar, list or dashboard cache it was opened from, so optimistic patches show without a second query
- New `walk-in-button.tsx` holds the "Add walk-in" button with its disabled-with-tooltip state for shops that are not
  approved; `lib/walk-in.ts` holds the pure time helpers (next 5-minute mark, end time)

**6.2**
- `day-grid.tsx`, `week-grid.tsx` and `time-axis.tsx` are one `time-grid.tsx`: both views are the same grid with
  different columns (staff for a day, days for a week), built by `buildColumns` in `booking-calendar.tsx`
- `AgendaItem` (in `agenda-list.tsx`) is the shared booking card, reused by the dashboard's schedule in 6.5
- The calendar's own **Add walk-in** button opens the same `WalkInDialog`, so a click on an empty cell can pass staff and
  time. For a shop that is not approved it is disabled with a `title` instead of the tooltip wrapper
- Pending actions are tracked in a tiny query-cache entry (`pendingActionKey`), so a block, card or sheet anywhere shows
  the spinner for a booking in flight
- `BOOKING_STATUS_ICONS` is now exported from the Phase 5 `booking-status-badge.tsx`, so blocks and badges share icons

**6.3**
- The "empty shop" state cannot tell a shop with no bookings at all from one with none upcoming without a second
  query. The default view (Upcoming, no filters) says "No upcoming bookings", suggests past bookings and links to the
  public shop page when approved. Any other empty view says "No bookings match these filters" with **Clear filters**
- Table (≥ 768 px) and cards (< 768 px) are chosen with `useIsMobile(768)`, so only one of them is in the DOM
- A reversed custom range (`from` after `to`) is swapped in the browser instead of sending a request the API would
  refuse with 400
- The **Bookings** sidebar link shipped with this task instead of 6.2, so no commit links to a missing page

**6.5**
- The dashboard queries live in `barber-bookings/repository.ts` (not a separate `dashboard-repository.ts`), because they
  reuse its private row select; the service, controller and routes are the planned `dashboard-*.ts` files
- 4 parallel queries after the shop lookup (today, next customer, counts, rating) instead of "at most 3": the rating
  is read from `shops` separately because `getOwnShop` does not select it
- No `app/barber/(dashboard)/loading.tsx`: a loading file at that segment would also show the dashboard skeleton while
  navigating to every other barber page. The dashboard shows its own skeleton while its query loads
- The dashboard page is a new `dashboard/dashboard-home.tsx` (with `stat-card.tsx`); the next customer card and the
  schedule live in the same file, and the schedule reuses `AgendaItem` from the calendar
- New `relativeStart` helper ("Now", "In 25 min", "Today, 3:00 PM", "Tomorrow, 10:30 AM") with tests

**Seed**
- Fade Studio already had a no-show and a walk-in. Today's bookings are now pinned to two staff, one of them a walk-in
  (new optional `staffIndex` on seed plan items), replacing the day-9 pending item so the shop stays within the seed
  test's 10–14 bookings. New seed test: two barbers booked today, one walk-in

**Live check (2026-11-23, local dev, remote Neon, Chrome, `barber@demo.com`)**
- The dev database was **not** re-seeded: `db:seed` resets every table and could wipe data the human entered. The
  check used the existing demo data (three staff and five bookings this week) plus one walk-in created through the UI
- Week view at 1440 px: day columns, brass "now" line, staff initials on blocks, the grid scrolls inside its card. Day
  view: one column per barber with initials avatars
- Clicking an empty 5 PM cell in Usman's column opened the walk-in dialog with that barber, today and 05:00 PM filled
  in, and the summary "30 min · PKR 900 · ends 5:30 PM". Saving put the block in his column. The public slots API then
  skipped 5:00 PM for him and resumed at 5:30 PM
- Opening the walk-in showed the sheet with "Cancel booking" only (the API's `actions`). Cancelling with a reason:
  the badge turned Cancelled with "Saving…" before the response (optimistic), the block left the grid (cancelled
  hidden), and the server reply added "Cancelled by you on 23 Nov 2026, 4:05 PM" with the reason
- `/barber/bookings?preset=all`: table with contact details and status chips; searching "Live" found the cancelled
  walk-in and wrote `q=Live` to the URL
- `/barber`: 1 booking today, 0 pending (Fade Studio auto-confirms), 5 this week (the same 5 active bookings the
  calendar shows), rating 4.5 from 4 reviews; next customer "In 9 min" with a phone link and Cancel
- 640 px (the browser's starting width): agenda cards instead of the grid. Dark mode checked on the week view
- Not checked live: 360 px (the window cannot get that narrow here; component tests cover the < 768 px layouts),
  confirm/complete/no-show on real customer bookings (left untouched; covered by API and component tests), the
  customer-side view of a barber cancel reason (Phase 5 detail page already renders `cancelReason`)
- The live check left one cancelled walk-in ("Live Check", Fade Studio, Usman Tariq, 23 Nov 5:00 PM) in the dev DB
- Fixes from the check (`fix(web): phase 6 live check fixes`): on 15-minute blocks the staff initials chip covered the
  name, so it now sits inline; Chrome's native clear button doubled the search box's own clear button

**Review fixes** (`fix(barber-bookings): phase 6 review fixes`, report `docs/reviews/phase-06-review.md`)
- High: 400 `VALIDATION_ERROR` tests for a malformed id on every id route (role table), a bad walk-in body (empty
  services, unknown key, non-ISO start, long name), a bad calendar date or view, plus shared-schema rejection tests
- Low: a failed optimistic action now restores only its own booking, so a parallel action on another booking keeps its
  state (test fails on the old whole-cache rollback)
- Low: the calendar query count note above is corrected

**Final run (whole repo, at `829421d` plus the live-check fix)**: `npm run lint` and `npm run typecheck` pass;
`npm test` api 574 passed (+2 opt-in perf tests skipped), web 334, shared 75. After the live-check fix the barber web
tests (69) and lint/typecheck were run again and pass
