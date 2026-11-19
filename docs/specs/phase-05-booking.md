# Phase 05 — Slots and booking — Specification

| Field | Value |
|---|---|
| Phase | 05 — Slots and booking (BUILDPLAN Phase 5, P1) |
| Status | Implemented  <!-- Draft → Approved → Implemented → Reviewed --> |
| Milestone | — (M2 completes at the end of Phase 6) |
| Author | Claude (phase-spec skill) |
| Created | 2026-11-18 |
| Approved | 2026-11-19 (human: "spec approved", all §6 answers as proposed) |
| Base commit | `428f3cb` |

> Drafted before the Phase 4 review (human decision, 2026-11-18: "I'll review phase 4 before building phase 5").
> The pipeline gate is waived for the **spec only**. `/build-phase 5` still waits for Phase 4 `Reviewed`. If the
> Phase 4 review changes a contract this spec uses (`PublicShop`, `publicShopWhere`, `lib/public-api.ts`,
> `services-list.tsx` "Book" links, the `/book/[shopSlug]` placeholder), update §4 before approval.

## 1. Goal

A logged-in customer opens `/book/<slug>` from a shop page, picks one or more services, an optional barber
("Any available" by default), a date and a free slot on the 15-minute grid, adds a note and confirms. The booking is
created in one transaction. The database exclusion constraint guarantees that two customers never get the same barber
at the same time, and the loser sees "Just taken" with fresh slots. The customer lands on a confirmation page with an
`.ics` download and a directions link, and manages bookings at `/account/bookings`: upcoming and past tabs, details,
cancel and reschedule up to 2 hours before the start, and "Book again".

## 2. Scope

| Task | Title | Pri | Needs | In scope? |
|---|---|---|---|---|
| 5.1 | `slot-engine.ts` pure functions `generateSlots`, `canTransition` + ≥ 15 unit tests | P1 | 3.4, 3.6 | ✅ |
| 5.2 | `GET /shops/:id/slots` endpoint (< 150 ms on seed data) | P1 | 5.1 | ✅ |
| 5.3 | `POST /bookings` in a transaction; 409 `SLOT_TAKEN` on `23P01`; auto-confirm vs pending; concurrency test | P1 | 5.2 | ✅ |
| 5.4 | Booking flow `/book/[shopSlug]`: services → staff → date + slots → summary + note → confirm; 409 refreshes slots | P1 | 5.3 | ✅ (replaces the Phase 4 placeholder) |
| 5.5 | `/book/success/[id]`: details, add to calendar (`.ics`), directions link | P2 | 5.4 | ✅ |
| 5.6 | `/account/bookings` (upcoming/past) and `/account/bookings/[id]`; cancel and reschedule (≥ 2 h before) | P1 | 5.3 | ✅ |
| 5.7 | Book again (prefill services) | P3 | 5.6 | ✅ |

No task is deferred. Every *Needs* points to Phase 3 or this phase.

**Out of scope for this phase:**
- Barber-side booking views and status actions (confirm, complete, no-show, barber cancel): Phase 6. Phase 5 builds
  `canTransition` for all statuses, but only the customer cancel uses it here
- Walk-ins (6.4). The engine already treats any `pending`/`confirmed` row as busy, so walk-ins will block slots for free
- Emails and in-app notifications (8.2, 8.3). Phase 5 adds a no-op `BookingEvents` hook that Phase 8 fills (§4 shared contracts)
- Reminders (8.4), reviews and the "Write review" button (Phase 7)
- Auto-marking past `pending` bookings. They stay `pending` and show under *Past* until the barber acts (Phase 6) or
  the optional `auto-no-show` job (ARCHITECTURE §10) exists
- Changing the services of an existing booking. Reschedule changes time and barber only. To change services the
  customer cancels and books again
- Payments. Prices are shown and copied into `booking_services`; nothing is charged
- `/account/profile` (linked from the user menu) is not a Phase 5 task

## 3. Prerequisites

- MEMORY.md: Phase 3 Review ✅. Phase 4 Build ✅ (commits `ff2face` … `08c6053`). **Phase 4 Review must be ✅ before
  `/build-phase 5`** (see the note under the header)
- Seed (1.4) has 6 approved shops with hours, staff, staff and shop-wide time off, and future `pending`/`confirmed`
  bookings, so slots have real gaps to test against
- No new accounts, API keys or environment variables. No database migration: `bookings`, `booking_services`, the
  `no_staff_overlap` exclusion constraint and both booking indexes exist since Phase 1
- No new npm dependencies. The date picker is a custom date strip (§6 Q1) and the `.ics` file is built by hand.
  New shadcn component: `tabs` (upcoming/past)
- CI already runs DB tests (`RUN_DB_TESTS: '1'` in `ci.yml`), so the must-run concurrency test runs in CI

## 4. Task specifications

### Shared contracts (built in 5.1–5.3, used by every task)

**Constants** (`packages/shared/src/booking/constants.ts`, exported from `index.ts`):

```ts
export const SLOT_STEP_MIN = 15;
export const CUSTOMER_CHANGE_CUTOFF_MIN = 120;   // FR-BOOK-06: cancel/reschedule until 2 h before start
export const MAX_SERVICES_PER_BOOKING = 10;
export const MAX_UPCOMING_BOOKINGS = 10;         // per customer, active + future (§6 Q4)
export const NEXT_AVAILABLE_SEARCH_DAYS = 14;
```

**Totals** (`packages/shared/src/booking/totals.ts`): `sumServices(items: { price: number; durationMin: number }[])
→ { totalPrice: number; durationMin: number }`. Prices are summed in integer paisa (`Math.round(p * 100)`) and
divided back, so float errors never reach `numeric(10,2)`. Used by the API (insert) and the web summary.

**Booking status flow** (ARCHITECTURE §8, FR-BOOK-05), `canTransition(from, to): boolean` in
`apps/api/src/modules/availability/slot-engine.ts`:

| From | Allowed to |
|---|---|
| `pending` | `confirmed`, `cancelled` |
| `confirmed` | `completed`, `cancelled`, `no_show` |
| `completed`, `cancelled`, `no_show` | nothing (final) |

Who may make a move is decided by the calling service (customer: only `→ cancelled` in Phase 5; barber: Phase 6).

**Error codes** added to `ERROR_CODES` in `packages/shared/src/api.ts` (Phase 5 block):

| Code | Status | When |
|---|---|---|
| `SERVICE_UNAVAILABLE` | 400 | A `serviceIds` entry is unknown, inactive or of another shop, or no active staff offers all selected services |
| `STAFF_UNAVAILABLE` | 400 | `staffId` is unknown, inactive, of another shop, or does not offer every selected service |
| `SLOT_UNAVAILABLE` | 409 | The start breaks a rule on re-check: off the 15-min grid, outside hours, in time off, before min notice, beyond max days ahead |
| `SLOT_TAKEN` | 409 | (exists) The start overlaps an active booking of that staff, found by the re-check **or** by Postgres `23P01` |
| `BOOKING_OVERLAP` | 409 | The customer already has an active booking overlapping this time, at any shop (§6 Q5) |
| `BOOKING_LIMIT` | 409 | The customer already has `MAX_UPCOMING_BOOKINGS` active future bookings |
| `CHANGE_WINDOW_CLOSED` | 409 | Cancel or reschedule less than 2 h before the current start |
| `INVALID_BOOKING_STATUS` | 409 | Cancel or reschedule a booking that is not `pending`/`confirmed` (`canTransition` fails) |

`SLOT_TAKEN` and `SLOT_UNAVAILABLE` both tell the UI to refetch slots. They differ only in the message
("This time was just taken" / "This time is no longer available").

**Shared Zod schemas** (new `packages/shared/src/schemas/booking.ts`):

```ts
const serviceIdList = z.array(uuidSchema).min(1, 'Pick at least one service')
  .max(MAX_SERVICES_PER_BOOKING).refine(allUnique, 'Each service once');

// GET /shops/:id/slots?date=&serviceIds=a,b&staffId=   (ARCHITECTURE §8 name, not the SRS "services=")
slotsQuerySchema = z.object({
  date: isoDateSchema,                                    // shop-local YYYY-MM-DD
  serviceIds: z.string().transform((s) => s.split(',').filter(Boolean)).pipe(serviceIdList),
  staffId: uuidSchema.optional(),                         // omitted = any staff
}).strict();

// GET /bookings/:id/slots?date=&staffId=   (reschedule: services come from the booking)
rescheduleSlotsQuerySchema = z.object({ date: isoDateSchema, staffId: uuidSchema.optional() }).strict();

createBookingSchema = z.object({
  shopId: uuidSchema,
  serviceIds: serviceIdList,
  staffId: uuidSchema.nullable().default(null),          // null = any available
  startsAt: isoDateTimeSchema,                            // instant of a slot start
  note: z.string().trim().max(500, 'Use at most 500 characters').optional(),
}).strict();

cancelBookingSchema     = z.object({ reason: z.string().trim().max(500).optional() }).strict();
rescheduleBookingSchema = z.object({ startsAt: isoDateTimeSchema,
                                     staffId: uuidSchema.nullable().default(null) }).strict();
myBookingsQuerySchema   = z.object({
  tab: z.enum(['upcoming', 'past']).default('upcoming'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(10),
}).strict();
bookingIdParamsSchema   = z.object({ id: uuidSchema });
```

**Response types** (new `packages/shared/src/types/booking.ts`):

```ts
type Slot = { start: string; end: string; staffIds: string[] };     // ISO UTC
type SlotsDayReason = 'past_date' | 'too_far' | 'closed' | 'time_off' | 'fully_booked';
type SlotsResponse = {
  date: string; timezone: string; durationMin: number;
  slots: Slot[];
  reason: SlotsDayReason | null;        // set only when slots is empty
  nextAvailableDate: string | null;     // set only when slots is empty: first date with a slot within 14 days
};

type BookingServiceLine = { serviceId: string; name: string; price: number; durationMin: number };
type BookingShop = { id: string; slug: string; name: string; logoUrl: string | null;
                     city: string | null; area: string | null; timezone: string };
type BookingSummary = {
  id: string; status: BookingStatus; startsAt: string; endsAt: string; totalPrice: number;
  shop: BookingShop;
  staff: { id: string; name: string };
  services: BookingServiceLine[];
  canCancel: boolean; canReschedule: boolean;    // computed by the API at request time
};
type BookingDetail = Omit<BookingSummary, 'shop'> & {
  shop: BookingShop & { address: string | null; phone: string | null; lat: number | null; lng: number | null };
  note: string | null; cancelReason: string | null; cancelledBy: BookingActor | null;
  cancelledAt: string | null; createdAt: string;
};
```

`canCancel = canReschedule = status ∈ {pending, confirmed} && startsAt − now ≥ 120 min`. Never returned:
`customer_id`, reminder columns, walk-in fields, or any other customer's data.

**`PublicShop` gains booking rules** (additive change to the Phase 4 type and `GET /shops/:slug`):
`bookingRules: { minNoticeMin: number; maxDaysAhead: number; autoConfirm: boolean }`. The flow needs them to draw the
date strip and the "confirmed instantly / shop will confirm" text before any slot request.

**Booking events hook** (`apps/api/src/modules/bookings/events.ts`):
`type BookingEvents = { created(b: BookingDetail): Promise<void>; cancelled(b): Promise<void>; rescheduled(b): Promise<void> }`
with a no-op default, injected through `AppDeps.bookingEvents`. The service calls it **after** the transaction commits.
A thrown error is logged (`booking_event_failed`, booking id only) and never fails the request. Task 8.2 passes the
email and notification implementation. Tests pass a spy.

**Time handling.** All instants are UTC `timestamptz`. Shop-local wall-clock times are converted with `date-fns-tz`
`fromZonedTime` / `formatInTimeZone` and `shops.timezone` (already a dependency of both apps). The engine never uses
the server's local zone.

---

### Task 5.1 — Slot engine and status rules

**Requirements:** BUILDPLAN 5.1 · FR-BOOK-02, FR-BOOK-04, FR-BOOK-05 · ARCHITECTURE §8 · NFR-14, NFR-16

**What to build:** pure functions with no database or HTTP access.

**Files to create or change:**
- `apps/api/src/modules/availability/slot-engine.ts`, `slot-engine.test.ts` (new)
- `packages/shared/src/booking/constants.ts`, `totals.ts`, `totals.test.ts` (new); export from `packages/shared/src/index.ts`

**Database:** none.

**Contract:**

```ts
type EngineInput = {
  date: string;                       // shop-local YYYY-MM-DD
  timezone: string;
  now: Date;
  durationMin: number;                // sum of selected services
  hours: ShopHoursDay[];              // 7 rows, shop-local HH:mm
  staffIds: string[];                 // candidates, already filtered (active, offer all services)
  timeOff: { staffId: string | null; start: Date; end: Date }[];   // null = whole shop
  busy: { staffId: string; start: Date; end: Date }[];             // active bookings only
  minNoticeMin: number;
  maxDaysAhead: number;
  stepMin?: number;                   // default SLOT_STEP_MIN
};
type EngineResult = { slots: { start: Date; end: Date; staffIds: string[] }[]; reason: SlotsDayReason | null };

function generateSlots(input: EngineInput): EngineResult;
function canTransition(from: BookingStatus, to: BookingStatus): boolean;
function isOnSlotGrid(start: Date, input: Pick<EngineInput, 'date' | 'timezone' | 'hours' | 'stepMin'>): boolean;
```

**Business rules** (in this order):
1. `today = formatInTimeZone(now, timezone, 'yyyy-MM-dd')`. `date < today` → `{ slots: [], reason: 'past_date' }`.
   `date > today + maxDaysAhead` days → `'too_far'`. With the default 30, today and the next 30 dates are bookable
2. Weekday of `date`, taken from the date string (0 = Sunday), not from a UTC instant. An `isClosed` row → `'closed'`
3. Window = `[fromZonedTime(date + opensAt, tz), fromZonedTime(date + closesAt, tz))`
4. Candidate starts = window start, then every `stepMin` minutes, while `start + durationMin ≤ window end`. The grid
   is anchored at `opensAt`, so a shop opening at 10:10 offers 10:10, 10:25 and so on
5. For each start and each staff id, the staff is free when `[start, end)` overlaps no shop-wide time off, none of
   that staff's time off and none of that staff's busy ranges (half-open overlap, reuse `rangesOverlap` from
   `time-off.ts`). A slot is kept when at least one staff is free. `staffIds` lists the free ones in input order
6. Drop starts earlier than `now + minNoticeMin`
7. Reason for an empty result: every start removed by shop-wide time off → `'time_off'`; otherwise `'fully_booked'`
   (this includes min notice passing closing time, and an empty `staffIds`)
8. Output sorted by start

**Edge cases:** a booking ending exactly at a slot start does not block it (`[)`); time off spanning midnight; a
service longer than the whole window gives no slots (`'fully_booked'`); a DST zone (`Europe/London`, last Sunday of
March) keeps local wall-clock slots correct even though `Asia/Karachi` has no DST; `now` on a different UTC date than
shop-local today.

**Tests** (`slot-engine.test.ts`, at least 15, BUILDPLAN *Done when*):
- `generates 15-minute starts from open to close minus duration`
- `anchors the grid at opensAt when the shop opens off the quarter hour`
- `returns closed for a closed weekday`
- `returns past_date for yesterday`, `returns too_far beyond maxDaysAhead`, `allows the date exactly maxDaysAhead away`
- `shop-wide time off removes every staff`, `returns time_off when shop time off covers the whole day`
- `staff time off removes only that staff`
- `active booking blocks overlapping starts but not the start at its end`
- `multi-service duration (30 + 45 min) shortens the last start`
- `duration longer than the window gives no slots`
- `min notice removes starts before now + minNoticeMin`
- `min notice past closing time gives fully_booked today`
- `any staff: slot kept when one of two staff is free, staffIds lists only free staff`
- `no candidate staff gives no slots`
- `uses the shop time zone, not UTC, for the weekday near midnight`
- `keeps local times across a DST change (Europe/London)`
- `isOnSlotGrid accepts grid starts and rejects 10:07`
- `canTransition` table test over all 25 pairs
- `sumServices adds prices in paisa without float error` (`totals.test.ts`)

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: ≥ 15 unit tests including closed days, time off, multi-service, min notice, max days ahead
- [ ] `slot-engine.ts` imports neither `db` nor Express
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 5.2 — `GET /shops/:id/slots`

**Requirements:** BUILDPLAN 5.2 · FR-BOOK-01, FR-BOOK-02 · ARCHITECTURE §8 · NFR-06

**What to build:** a public endpoint that loads one day's data in a few queries and calls the engine.

**Files to create or change:**
- `apps/api/src/modules/availability/slots-repository.ts` (new): `loadShopForSlots(db, shopId)` (public shop row with
  timezone, hours and booking rules, using `publicShopWhere`), `loadServices(db, shopId, ids)`,
  `loadCandidateStaff(db, shopId, serviceIds, staffId?)`, `loadTimeOff(db, shopId, from, to)`,
  `loadBusy(db, staffIds, from, to, excludeBookingId?)`
- `apps/api/src/modules/availability/slots-service.ts` (new): `getSlots(shopId, query, now)` plus
  `resolveBookingInputs()` (services, candidate staff, duration; throws the 400 codes), shared with 5.3 and 5.6
- `apps/api/src/modules/availability/slots-controller.ts`, `slots-routes.ts` (new)
- `apps/api/src/app.ts`: mount `slotRoutes()` at `/shops` **before** `publicShopRoutes()` (that router sets
  `Cache-Control: public, max-age=60`, which slots must not get)
- `packages/shared/src/schemas/booking.ts`, `types/booking.ts` (new); `PublicShop.bookingRules` in `types/public.ts`
  and `modules/shops/public-repository.ts` (`findPublicShop` selects the three columns)
- `apps/api/src/modules/availability/slots.db.test.ts`, `slots-perf.db.test.ts` (new)

**Database:** none. Queries use `bookings_shop_starts_idx`, `time_off_shop_starts_idx`, `staff_services_pkey`.

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `GET /api/v1/shops/:id/slots` | Public: guest, customer, barber and admin all allowed | params `{ id: uuid }`, query `slotsQuerySchema` | 200 `SlotsResponse`, `Cache-Control: no-store` | 400 VALIDATION_ERROR, 400 SERVICE_UNAVAILABLE, 400 STAFF_UNAVAILABLE, 404 NOT_FOUND (unknown, malformed or non-public shop), 429 RATE_LIMITED |

No role gets 403: slots are public data (the profile already shows hours and staff). The route is called from the
browser, not from server components, so it has a per-IP limit of 120 requests per minute (`createRateLimiter`).

**Business rules:**
1. The shop must pass `publicShopWhere` (approved, owner active), else 404 "Shop not found", as in Phase 4. A
   malformed id is also 404 (reuse `paramsOr404`)
2. Every service id must be active and belong to the shop, else 400 `SERVICE_UNAVAILABLE` with
   `details: { serviceIds: [bad ids] }`
3. Candidate staff = active staff of the shop who offer **all** services (`staff_services` grouped, count = n). With
   `staffId`, that staff must be among them, else 400 `STAFF_UNAVAILABLE`. Without it, no candidate at all → 400
   `SERVICE_UNAVAILABLE` ("No barber offers this combination")
4. Data range = shop-local `[date 00:00, date+1 00:00)` in UTC. Busy = bookings of candidate staff with
   `status IN ('pending','confirmed')` overlapping the range. Time off = rows of the shop overlapping the range
5. `nextAvailableDate` is computed only when `slots` is empty and `reason` is not `'too_far'`. Walk forward day by
   day, at most `NEXT_AVAILABLE_SEARCH_DAYS` days and never past the max-days limit. Time off and busy rows for the
   whole span load in **one** query each. Return the first date with a slot, else null
6. Times in the response are ISO UTC strings. `timezone` is the shop's

**Tests** (`slots.db.test.ts`, fixtures from `src/test/shops.ts`; the service takes an injected `now`):
- `returns slots for a guest without cookies`, `sends Cache-Control no-store`
- `same body for a guest and a logged-in customer`
- `hides starts overlapping a confirmed and a pending booking; a cancelled booking does not block`
- `respects shop-wide and staff time off`
- `any staff merges staff ids; staffId limits to one staff`
- `400 SERVICE_UNAVAILABLE for an inactive service, a service of another shop, and a combination no staff offers`
- `400 STAFF_UNAVAILABLE for staff of another shop and inactive staff`
- `400 VALIDATION_ERROR for a bad date, empty serviceIds, 11 services, duplicate ids`
- `404 for a pending shop, a shop of a deactivated owner, an unknown id, a malformed id`
- `closed day returns reason closed and nextAvailableDate`
- `429 after 120 requests in a minute from one IP`
- Perf (`slots-perf.db.test.ts`, gated by `PERF=1` like Phase 4's search perf test): a shop with 5 staff and 300
  bookings in the next 30 days; 20 warm calls; p95 server time < 150 ms

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: returns slots in < 150 ms on seed data (perf test run once with `PERF=1`, result in §8)
- [ ] `GET /shops/:slug` returns `bookingRules`; Phase 4 tests updated and green
- [ ] At most 5 queries per request without `nextAvailableDate`, 7 with it
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 5.3 — `POST /bookings` and the concurrency test

**Requirements:** BUILDPLAN 5.3 · FR-BOOK-03, FR-BOOK-04, FR-BOOK-05 · ARCHITECTURE §5, §8 · NFR-12, NFR-16

**What to build:** the `bookings` module and booking creation in one transaction.

**Files to create or change:**
- `apps/api/src/modules/bookings/routes.ts`, `controller.ts`, `service.ts`, `repository.ts`, `events.ts` (new)
- `apps/api/src/modules/bookings/bookings.db.test.ts`, `concurrency.db.test.ts` (new)
- `apps/api/src/app.ts`: `v1.use('/bookings', bookingRoutes({ events: deps.bookingEvents }))`; add `AppDeps.bookingEvents?`
- `apps/api/src/lib/pgErrors.ts`: add `isExclusionViolation(error, constraint)` (code `23P01`)
- `packages/shared/src/api.ts`: the Phase 5 error codes

**Database:** no change. Writes `bookings` and `booking_services` (service name, price and duration copied).

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `POST /api/v1/bookings` | customer | `createBookingSchema` | 201 `BookingDetail` | 400 VALIDATION_ERROR / SERVICE_UNAVAILABLE / STAFF_UNAVAILABLE, 401, 403 FORBIDDEN (barber, admin), 404 NOT_FOUND (shop not public), 409 SLOT_TAKEN / SLOT_UNAVAILABLE / BOOKING_OVERLAP / BOOKING_LIMIT, 429 |

The router uses `authenticate, authorize('customer'), noStore`. Create, cancel and reschedule share one per-user
limiter of 20 per minute (`createRateLimiter({ byUser: true })`).

**Business rules** (`createBooking(customerId, body, now)`):
1. Before the transaction: load the public shop (404), call `resolveBookingInputs` (400s), and check `isOnSlotGrid`
   and the window rules for `startsAt` → 409 `SLOT_UNAVAILABLE`. `endsAt = startsAt + durationMin`
2. `BEGIN`. Lock the customer's `users` row (`FOR UPDATE`), so one customer's bookings are created one at a time
3. Active future bookings of the customer ≥ `MAX_UPCOMING_BOOKINGS` → 409 `BOOKING_LIMIT`
4. An active booking of the customer overlapping `[startsAt, endsAt)` → 409 `BOOKING_OVERLAP`
5. Re-run the engine for that date inside the transaction (same loaders on `tx`). The start must be in `slots`.
   Missing because every candidate staff is busy → 409 `SLOT_TAKEN`; missing for any other rule → 409 `SLOT_UNAVAILABLE`
6. Staff = the given `staffId`, or each free staff of that slot in `staffIds` order. Insert inside a savepoint
   (`tx.transaction`). On `23P01` with "any staff", roll back the savepoint and try the next free staff. When all
   fail, or when the staff was given, throw 409 `SLOT_TAKEN`. The error handler's `23P01` mapping stays as a safety net
7. Status = `confirmed` if `shops.auto_confirm`, else `pending`. `total_price = sumServices(...)`. Insert
   `booking_services` rows with `service_name`, `price_at_booking`, `duration_at_booking`
8. `COMMIT`, then `events.created(booking)`. Return `BookingDetail` with 201
9. Logs carry booking id, shop id and status only, never the note

**Edge cases:** price changed between page load and confirm (the stored price is the one at insert, shown on the
success page); a service deactivated mid-flow (400 `SERVICE_UNAVAILABLE`); a `startsAt` with a non-UTC offset is
accepted and normalised.

**Tests:**
- `bookings.db.test.ts`: `creates a confirmed booking at an auto-confirm shop`, `creates a pending booking otherwise`,
  `copies service name, price and duration`, `any staff picks the first free staff`, `401 without cookie`,
  `403 for barber`, `403 for admin`, `404 for a pending shop`, `400 for each validation and unavailable case`,
  `409 SLOT_UNAVAILABLE off grid, before min notice, beyond max days, on a closed day`,
  `409 SLOT_TAKEN when the slot is booked`, `409 BOOKING_OVERLAP across two shops`,
  `409 BOOKING_LIMIT at 10 upcoming`, `calls events.created after commit and not on failure`,
  `event error does not fail the request`, `never returns customer_id`
- `concurrency.db.test.ts` (**must run in CI; never behind `PERF`**):
  `two parallel bookings of the same staff and slot: exactly one 201 and one 409 SLOT_TAKEN` (two customers,
  `Promise.all`, repeated 5 times on fresh slots), `any staff with two free staff: both parallel requests get 201 on
  different staff`, `database holds one active booking per staff for that range`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: concurrency test, 2 parallel requests → one 201, one 409
- [ ] The transaction rolls back fully on any error (no orphan `booking_services`)
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 5.4 — Booking flow `/book/[shopSlug]`

**Requirements:** BUILDPLAN 5.4 · FR-BOOK-01, FR-BOOK-03, FR-BOOK-04 · SRS page `/book/[shopSlug]` · ARCHITECTURE §12 · NFR-10, NFR-11

**What to build:** a four-step client flow that replaces the `ComingSoon builtIn="5.4"` placeholder.

**Files to create or change:**
- `apps/web/src/app/(customer)/book/[shopSlug]/page.tsx` (replace) and `loading.tsx` (new). A server shell with
  `SiteHeader` and `robots: { index: false }` that renders `<BookingFlow slug>` inside `<Suspense>`
- `apps/web/src/components/booking/booking-flow.tsx` (client, owns state), `booking-stepper.tsx`, `service-step.tsx`,
  `staff-step.tsx`, `slot-picker.tsx` (date strip + slot grid, reused by reschedule), `date-strip.tsx`,
  `slot-grid.tsx`, `confirm-step.tsx`, `booking-summary.tsx` (new)
- `apps/web/src/lib/booking-flow.ts` + `booking-flow.test.ts` (new): pure `parseFlowParams(searchParams, shop)`,
  `flowHref(slug, state)`, `dateStripDays(shop, today)`
- `apps/web/src/lib/queries/bookings.ts` (new): `useBookableShop(slug)` (browser `GET /api/v1/shops/:slug`, fresh,
  not the cached server fetcher), `useSlots(shopId, date, serviceIds, staffId)`, `useCreateBooking()`, `useBooking(id)`
- `apps/web/src/lib/format.ts`: `formatSlotTime(iso, tz)` (`h:mm a`), `formatDateTime(iso, tz)`
  (`DD MMM YYYY, h:mm a`, ARCHITECTURE §12), `formatDayChip(date)`

**State and URL.** Selections live in the URL, so a reload or a shared link restores them and browser Back steps
back: `?services=a,b&staff=<id|any>&date=YYYY-MM-DD&step=1..4`. Moving between steps uses `router.push`; choosing
inside a step uses `router.replace`. Unknown or stale ids are dropped with an inline notice ("Some services are no
longer offered"). The Phase 4 profile links `?services=<id>` open step 1 with that service ticked. The chosen slot
stays in component state only, because it can go stale.

**Layout** (ui-ux-pro-max *Booking & Appointment* pattern, Soft UI Evolution; progress indicator and submit feedback rules):
- Header block: shop name (Playfair Display), area and city, a link back to `/shops/<slug>`
- `BookingStepper`: four labelled steps *Services · Barber · Date & time · Confirm*, `aria-current="step"` on the
  active one, and "Step 2 of 4" text for screen readers. Done steps are buttons that jump back; later steps are disabled
- ≥ 1024 px: two columns. Step content on the left (`max-w-2xl`); a sticky `BookingSummary` card on the right
  (`top-24`, `rounded-xl shadow-sm`) with chosen services and prices, barber, date and time, total duration and the
  **total** (`tabular-nums`)
- < 1024 px: one column. A fixed bottom bar (`bg-card border-t shadow-md`, safe-area padding) shows total and
  duration plus the primary **Continue** button (`bg-brand text-brand-foreground`, ≥ 44 px). The page has bottom
  padding so the bar never covers content. A "View summary" button in the bar opens the summary in a bottom `Sheet`
- **Step 1, Services:** checkbox cards grouped by category (`Checkbox` with a label covering the card, ≥ 44 px):
  name, duration, price. Only bookable services (Phase 4 rule). Continue is disabled until one is ticked, with helper
  text saying why. At 10 services the remaining boxes are disabled with a note
- **Step 2, Barber:** `RadioGroup` cards: "Any available barber" (default, `Users` icon) and every staff member who
  offers **all** chosen services (avatar, name). When only one staff qualifies, the step is skipped and the stepper
  shows that name as done
- **Step 3, Date & time:** `DateStrip` is a horizontally scrollable row of day chips from today to today +
  `maxDaysAhead` (weekday, day number, month on the 1st), with previous/next week buttons (`ChevronLeft`/`ChevronRight`
  with `aria-label`). Closed weekdays and days fully covered by a shop closure are disabled and labelled "Closed".
  Below it, `SlotGrid` groups slots under *Morning* (before 12:00), *Afternoon* (12:00–16:59) and *Evening* (17:00 on)
  in a grid of 3 columns at 360 px, 4 at 768 px and 6 at 1024 px. A free slot is an outline button
  `border-success text-success`; the chosen one is `bg-brand text-brand-foreground` with a `Check` icon and
  `aria-pressed="true"`. Each group is `role="group"` with a heading. When the browser zone differs from the shop's,
  a note says "Times are in Pakistan time (PKT)" (zone name from `Intl`). An empty day shows a message for its
  `reason` ("Closed on Sundays", "Fully booked", "Shop closed for a holiday") and a **Next available: Thu 21 Nov**
  button when `nextAvailableDate` is set
- **Step 4, Confirm:** a read-only summary (shop, services, barber or "Any available", date and time in the shop
  zone, duration, total); an optional note (`Textarea`, React Hook Form with `createBookingSchema.pick({ note })`, live
  counter out of 500); the policy line "Free cancellation until 2 hours before your appointment"; and a status line
  from `bookingRules.autoConfirm` ("Confirmed instantly" or "The shop confirms your request. You'll see it in My
  bookings"). **Confirm booking** shows a spinner and stays disabled while the request runs (no double submit)

**Behaviour:**
1. Success → `router.replace('/book/success/<id>')`, so Back never resubmits, and invalidate `['bookings']`
2. 409 `SLOT_TAKEN` or `SLOT_UNAVAILABLE` → toast "Just taken, pick another slot", go to step 3, clear the chosen slot,
   refetch that day's slots and move focus to the slot heading (BUILDPLAN *handles 409 by refreshing slots*)
3. 400 `SERVICE_UNAVAILABLE` or `STAFF_UNAVAILABLE` → refetch the shop and go back to the step at fault with an inline alert
4. 409 `BOOKING_OVERLAP` or `BOOKING_LIMIT` → inline alert on step 4 with a link to `/account/bookings`
5. Slots refetch on window focus and every 60 s while step 3 is open (`refetchInterval`)
6. Guests are sent to `/login?next=/book/<slug>?…` by `proxy.ts` (exists). The query string survives the login

**States:** loading (`loading.tsx` and step skeletons; 12 skeleton pills for the slot grid); error (shop fetch fails
→ error card with Retry; slots fail → inline alert with Retry); not found (non-public shop → "Shop not found" with a
link to `/shops`); empty (no bookable services → "This shop is not taking online bookings yet").

**Accessibility:** focus moves to the step heading on every step change. Day and slot buttons are real buttons with
full names ("10:30 AM, Thursday 20 November"). Tab reaches everything; arrow keys are not required. Async messages
(slots loading, "Just taken") go through one `role="status"` region. `prefers-reduced-motion` turns off the step transition.

**Tests:**
- `lib/booking-flow.test.ts`: `parses services, staff and date from the URL`, `drops unknown service ids`,
  `drops a date outside the window`, `dateStripDays marks closed weekdays`
- `components/booking/*.test.tsx` (Testing Library, mocked queries): `service step needs one service`,
  `staff step lists only staff who offer all services`, `skips the staff step when one staff qualifies`,
  `slot grid groups by part of day and marks the chosen slot`, `empty day shows the reason and next available`,
  `confirm submits once while pending`, `409 SLOT_TAKEN returns to step 3 and refetches slots`,
  `booking summary totals prices`
- Live check (Chrome, local dev): a full booking as `customer@demo.com`, timed from shop page to success page

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: a full booking in the browser in < 60 s (live check, time recorded in §8)
- [ ] Works at 360, 768, 1024 and 1440 px; the bottom bar never hides content; touch targets ≥ 44 px
- [ ] A reload on any step restores the selections; Back goes to the previous step
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 5.5 — `/book/success/[id]` (P2)

**Requirements:** BUILDPLAN 5.5 · SRS page `/book/success/[id]`

**What to build:** a confirmation page with a calendar file and directions.

**Files to create or change:**
- `apps/web/src/app/(customer)/book/success/[id]/page.tsx` (new, server shell, `noindex`) and client
  `components/booking/booking-success.tsx`
- `apps/web/src/components/booking/add-to-calendar-button.tsx`, `directions-link.tsx`, `booking-status-badge.tsx` (new)
- `apps/web/src/lib/ics.ts` + `ics.test.ts` (new): `buildIcs(booking: BookingDetail, origin: string): string`
- `apps/web/src/lib/booking-status.ts`: add `bookingStatusTone(status)` returning token classes: `pending`
  `bg-warning text-warning-foreground`, `confirmed` `bg-info text-info-foreground`, `completed`
  `bg-success text-success-foreground`, `cancelled` `bg-cancelled text-cancelled-foreground`, `no_show`
  `bg-destructive text-white`. The badge always shows label and icon (`Clock`, `CircleCheck`, `CheckCheck`,
  `CircleX`, `UserX`)

Uses `GET /bookings/:id`, added in 5.4 (§5).

**UI:** a centred card (`max-w-xl`): success icon (`CircleCheck`, `text-success`), heading "You're booked" or
"Request sent" for `pending`, status badge, shop name and address, date and time in the shop zone, barber, services
with total, note. Actions: **Add to calendar** (downloads `booking-<shop-slug>-<yyyy-MM-dd>.ics`), **Directions**
(external link, new tab, `rel="noopener noreferrer"`, `aria-label` names the shop), **View my bookings**,
**Back to shop**. Loading skeleton; 403 or 404 → "Booking not found" with a link to My bookings; error with Retry.

**`.ics` rules** (RFC 5545, no dependency): `BEGIN:VCALENDAR`, `VERSION:2.0`, `PRODID:-//Barber Booking//EN`,
`METHOD:PUBLISH`, one `VEVENT` with `UID:<booking id>@barber-booking`, `DTSTAMP`, `DTSTART` and `DTEND` in UTC
(`yyyyMMddTHHmmssZ`), `SUMMARY:<services> at <shop>`, `LOCATION:<address, city>`, `DESCRIPTION` with the barber and
a link to `<origin>/account/bookings/<id>`, and `STATUS:CONFIRMED` or `TENTATIVE`. Text is escaped (backslash,
`;`, `,`, newline as `\n`), lines fold at 75 octets, lines end with CRLF. Download via `Blob` and an object URL that
is revoked after the click.

**Directions:** `https://www.google.com/maps/dir/?api=1&destination=<lat>,<lng>` when the shop has a pin, else
`destination=<encoded address, city>`. Hidden when neither exists. It is a plain link: no API key, no script.

**Tests:** `ics.test.ts`: `builds a valid VEVENT in UTC`, `escapes commas, semicolons and newlines`,
`folds long lines`, `uses TENTATIVE for pending`. `booking-success.test.tsx`: `shows Request sent for pending`,
`hides directions without pin and address`, `download creates an .ics blob`.

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: the `.ics` downloads and imports into a calendar app (live check)
- [ ] Another customer's booking id shows "Booking not found"
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 5.6 — My bookings, cancel, reschedule

**Requirements:** BUILDPLAN 5.6 · FR-BOOK-06, FR-BOOK-09 · SRS pages `/account/bookings`, `/account/bookings/[id]` · ARCHITECTURE §6 (ownership in service), §8

**What to build:** the customer booking API (list, cancel, reschedule, reschedule slots; detail comes from 5.4) and
two pages.

**Files to create or change:**
- `apps/api/src/modules/bookings/*`: list, cancel, reschedule, reschedule slots; `ownership.ts` with
  `assertBookingCustomer(booking, userId)`
- `apps/api/src/modules/bookings/my-bookings.db.test.ts`, `cancel-reschedule.db.test.ts`, `roles.db.test.ts` (new)
- `apps/web/src/app/(customer)/account/page.tsx`: replace the placeholder with `redirect('/account/bookings')`
- `apps/web/src/app/(customer)/account/bookings/page.tsx`, `loading.tsx`, `[id]/page.tsx`, `[id]/loading.tsx` (new)
- `apps/web/src/components/booking/my-bookings.tsx`, `booking-card.tsx`, `booking-detail.tsx`,
  `cancel-booking-dialog.tsx`, `reschedule-dialog.tsx` (new); `components/ui/tabs.tsx` (shadcn add)
- `apps/web/src/lib/queries/bookings.ts`: `useMyBookings(tab, page)`, `useRescheduleSlots`, `useCancelBooking`,
  `useRescheduleBooking`

**Database:** none. `bookings_customer_starts_idx` serves the list.

**API contract** (router `authenticate, authorize('customer'), noStore`; barber and admin get 403 on every route):

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `GET /api/v1/bookings/me` | customer (own) | query `myBookingsQuerySchema` | 200 `{ data: BookingSummary[], meta: { page, limit, total } }` | 400, 401, 403 (barber, admin) |
| `GET /api/v1/bookings/:id` (built in 5.4) | customer (own booking) | params `bookingIdParamsSchema` | 200 `BookingDetail` | 400, 401, 403 FORBIDDEN (barber, admin, another customer's booking), 404 |
| `POST /api/v1/bookings/:id/cancel` | customer (own) | `cancelBookingSchema` | 200 `BookingDetail` | 400, 401, 403, 404, 409 INVALID_BOOKING_STATUS / CHANGE_WINDOW_CLOSED, 429 |
| `PATCH /api/v1/bookings/:id` (reschedule) | customer (own) | `rescheduleBookingSchema` | 200 `BookingDetail` | 400 VALIDATION_ERROR / STAFF_UNAVAILABLE / SERVICE_UNAVAILABLE, 401, 403, 404, 409 INVALID_BOOKING_STATUS / CHANGE_WINDOW_CLOSED / SLOT_TAKEN / SLOT_UNAVAILABLE / BOOKING_OVERLAP, 429 |
| `GET /api/v1/bookings/:id/slots` | customer (own) | `rescheduleSlotsQuerySchema` | 200 `SlotsResponse` | 400, 401, 403, 404, 409 INVALID_BOOKING_STATUS |

`/bookings/me` is registered before `/bookings/:id`. A booking of another customer answers 403 FORBIDDEN "This
booking belongs to another customer". Ownership is checked in the service after loading by id; an unknown id is 404.

**Business rules:**
1. *Upcoming* = `status IN ('pending','confirmed') AND starts_at >= now`, sorted `starts_at ASC`. *Past* = every other
   booking of the customer, sorted `starts_at DESC`. Walk-ins never appear (no `customer_id`)
2. Cancel: `canTransition(status, 'cancelled')` must hold, else 409 `INVALID_BOOKING_STATUS`. `starts_at − now < 120 min`
   → 409 `CHANGE_WINDOW_CLOSED`. Sets `status = 'cancelled'`, `cancelled_by = 'customer'`, `cancelled_at = now` and
   the optional `cancel_reason`. The update has `WHERE status IN ('pending','confirmed')`, so a parallel barber
   action is never overwritten (0 rows → re-read and answer 409). Then `events.cancelled`
3. Reschedule ("same checks", FR-BOOK-06): status active and current start ≥ 2 h away (409s as above). Services stay
   the booking's `booking_services` with their durations at booking. Each service must still be active and the target
   staff must still offer them all (400 otherwise). The new start passes the same checks as 5.3 steps 1, 4, 5 and 6,
   with the booking's own row left out of busy ranges and out of the customer-overlap check. One transaction: lock the
   booking row `FOR UPDATE`, update `starts_at`, `ends_at`, `staff_id`; `23P01` → 409 `SLOT_TAKEN`
4. Status after reschedule: `confirmed` at auto-confirm shops; back to `pending` at manual-confirm shops (§6 Q3).
   Prices do not change. Then `events.rescheduled`
5. Reschedule slots: the engine with the booking's services and duration, its own row excluded, optional `staffId`
   (default any)

**UI:**
- `/account/bookings` (client data, page shell like `/account/favourites`): heading "My bookings" and `Tabs`
  *Upcoming* / *Past* synced to `?tab=`, with `?page=` through the existing `ResultsPagination`. `BookingCard`: shop
  logo (`next/image`, alt = shop name), shop name, date and time in the shop zone (`tabular-nums`), services (comma
  list, truncated), barber, total, status badge. Upcoming actions: **View**, **Reschedule** and **Cancel**, shown only
  when `canReschedule`/`canCancel`; otherwise a muted line "Changes close 2 hours before the start". Past actions:
  **Book again** (5.7) and **View**. Cards stack at 360 px, actions wrap, every action is ≥ 44 px
- Empty: Upcoming "No upcoming bookings" with **Find a barber** (`/shops`); Past "No past bookings yet". Loading:
  three card skeletons. Error: alert with Retry
- `/account/bookings/[id]`: header with status badge and date and time; shop block (name links to the profile,
  address, phone as a `tel:` link, `DirectionsLink`); services table with total; barber; note; cancellation block when
  cancelled (who, when, reason). Same actions as the card, plus **Add to calendar** for active bookings. 403 or 404 →
  "Booking not found"
- `CancelBookingDialog` (`AlertDialog`): title "Cancel this booking?", shop and time, optional reason `Textarea`
  (React Hook Form + `cancelBookingSchema`), buttons **Keep booking** (initial focus) and **Cancel booking**
  (`destructive`). Success toast "Booking cancelled"; the card moves to Past through query invalidation
- `RescheduleDialog`: a `Dialog` from 768 px, a full-height bottom `Sheet` below. Barber select (current barber, "Any
  available", other qualifying staff), the shared `SlotPicker` fed by `useRescheduleSlots`, and "Currently: …".
  **Confirm new time** → toast "Booking moved to …". At manual-confirm shops the toast and the badge say it waits for
  confirmation again. 409 handling as in 5.4 (refetch slots, keep the dialog open)
- 409 `CHANGE_WINDOW_CLOSED` from either dialog (time passed while the page was open) → inline alert and a refetch,
  so the buttons disappear

**Tests:**
- `my-bookings.db.test.ts`: `upcoming lists active future bookings ascending`, `past lists cancelled, completed,
  no-show and passed pending bookings descending`, `paginates`, `never shows another customer's bookings`,
  `canCancel is false inside 2 hours`
- `cancel-reschedule.db.test.ts`: `cancels a confirmed booking and frees the slot` (the slot reappears in
  `GET /shops/:id/slots`), `409 CHANGE_WINDOW_CLOSED at 1 h 59 min`, `allows cancel at exactly 2 h`,
  `409 INVALID_BOOKING_STATUS for a completed booking`, `reschedules to a free slot and keeps prices`,
  `reschedule can move 15 minutes later, overlapping its own old time`, `reschedule to a taken slot gives 409
  SLOT_TAKEN`, `manual-confirm shop returns to pending`, `auto-confirm shop stays confirmed`,
  `reschedule fails 400 when a service was deactivated`, `events called once per change`
- `roles.db.test.ts`, table-driven over **every** `/bookings*` route (Phase 3 review lesson): 401 without a cookie,
  403 for barber, 403 for admin, 403 for another customer's booking id
- Web: `booking-card.test.tsx` (`hides cancel when canCancel is false`, `status badge has label and icon`),
  `cancel-booking-dialog.test.tsx` (`Keep booking has initial focus`, `sends the reason`),
  `reschedule-dialog.test.tsx` (`409 keeps the dialog open and refetches`)

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: cancel and reschedule rules enforced in the API, with tests
- [ ] Every route has a 403 test for barber, admin and another customer
- [ ] `/account` lands on `/account/bookings`
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 5.7 — Book again (P3)

**Requirements:** BUILDPLAN 5.7 · FR-BOOK-09

**What to build:** a **Book again** link on past booking cards and on the detail page of a finished booking.

**Files to create or change:** `components/booking/book-again-link.tsx` (new), used by `booking-card.tsx` and
`booking-detail.tsx`; `lib/booking-flow.ts` gains `bookAgainHref(booking)`.

**Rules:**
1. Link = `/book/<shop slug>?services=<the booking's service ids>&staff=<staff id>`; the staff is a suggestion
2. The flow's URL parsing (5.4) drops services that are no longer bookable and staff who no longer qualify, and shows
   "Some services from your last visit are no longer offered" when it dropped any. If none remain, step 1 opens empty
   with that notice
3. When every service remains, the flow opens directly on step 3 (date and time). The stepper still allows going back
4. A shop that is no longer public shows the flow's "Shop not found" state

**Tests:** `book-again-link.test.tsx`: `puts services and staff in the URL`. `booking-flow.test.ts`:
`book again opens on step 3 when every service is still bookable`, `drops a removed service and shows the notice`.

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: one click opens the flow with services selected
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

## 5. Implementation order

One commit per task, `feat(<area>): 5.x <short title>` (areas: `availability`, `bookings`, `web`).

1. **5.1** slot engine, totals and constants: pure and fully unit-tested before any I/O
2. **5.2** slots endpoint and `PublicShop.bookingRules`: needs the engine and gives the UI real data
3. **5.3** `POST /bookings`, events hook, error codes and the concurrency test: the core write
4. **5.4** booking flow. It also adds `GET /bookings/:id` with its 401/403 tests, because the success redirect needs it
5. **5.5** success page, `.ics`, directions, status badge
6. **5.6** the rest of the customer API, account pages and dialogs
7. **5.7** book again
8. Live checks in Chrome (§7), then hand off to `/review-phase 5`

## 6. Risks and open questions

| # | Question or risk | Proposed answer | Needs human? |
|---|---|---|---|
| 1 | Date picker: shadcn `calendar` needs `react-day-picker`, a new dependency | A custom horizontal date strip (today to +`maxDaysAhead`, week paging). No new dependency, better on phones, and 30 days fit a strip | Yes |
| 2 | Is `GET /shops/:id/slots` public or customer-only? | Public, as in the SRS API list; per-IP limit 120/min; `no-store` | No |
| 3 | After a reschedule at a manual-confirm shop, does a confirmed booking go back to `pending`? | Yes. The barber agreed to the old time, not the new one. Auto-confirm shops stay `confirmed` | Yes |
| 4 | Abuse limits on bookings | At most 10 active upcoming bookings per customer (409 `BOOKING_LIMIT`), and 20 booking changes per minute per user | Yes |
| 5 | May one customer hold two overlapping bookings, e.g. for two children? | No in v1: 409 `BOOKING_OVERLAP` across all shops. It stops accidental double booking and slot hoarding | Yes |
| 6 | Customer cancel exactly at 2 h | Allowed at ≥ 120 min, refused below (FR-BOOK-06 "up to 2 hours before") | No |
| 7 | Reschedule count limit (no column tracks it) | No limit in v1. The 2 h rule and the overlap check are enough; revisit with admin data | No |
| 8 | Two customers pick the same "any staff" slot at once | Savepoint retry with the next free staff, so both succeed when two barbers are free (tested) | No |
| 9 | Phase 4 was not reviewed when this spec was drafted; its fixes might touch `PublicShop` or the profile's Book links | **Resolved 2026-11-19:** the Phase 4 review passed with notes (`b21c7be`). Its fixes (image loader, header at 360 px) do not change `PublicShop`, `publicShopWhere`, `services-list.tsx` or `book-now.tsx`, so §4 stands | No |
| 10 | Who runs the live checks (< 60 s booking, `.ics` import, four widths)? | Claude in Chrome on local dev with `customer@demo.com`, as in Phase 4. The human can import the `.ics` into their own calendar | Yes |
| 11 | Notifications on create, cancel and reschedule | A no-op `BookingEvents` hook now, filled in 8.2 (sent after commit, ARCHITECTURE §8 "queue notifications") | No |
| 12 | Slots perf on Neon (cold connect about 2 s from this machine) | Measure warm server time in a `PERF=1` test, like Phase 4's search perf test | No |
| 13 | Directions use a Google Maps URL | Fine: a plain link with no key or script. OpenStreetMap's directions URL is the alternative | No |
| 14 | ARCHITECTURE updates | Add the Phase 5 error codes and the reschedule status rule to §8 during the build | No |

## 7. Phase verification checklist

- [ ] Every in-scope task meets its acceptance criteria
- [ ] BUILDPLAN *Definition of done* holds for every task (loading, empty and error states; 360 px; 403 tests)
- [ ] The concurrency test runs and passes in the normal `npm test` (not gated by `PERF`)
- [ ] Live check: shop page → book with any barber → success → `.ics` download → My bookings → reschedule → cancel.
      A second browser books the same slot and sees "Just taken". Widths 360, 768, 1024, 1440 px; dark mode
- [ ] ARCHITECTURE §8 updated (error codes, reschedule status rule) and logged in MEMORY.md *Decisions log*
- [ ] MEMORY.md tracker, pipeline and session log updated
- [ ] No secrets committed. No new env vars

## 8. Implementation notes

Deviations from this spec, with reasons.

**5.1**
- `isOnSlotGrid(start, { timezone, hours, stepMin })` derives the shop-local date from `start` itself instead of taking
  `date`, so a caller cannot pass a date that disagrees with the instant
- `addDaysIso`, `weekdayOf` and a new `dateInZone` live in `packages/shared/src/booking/dates.ts` (the engine
  re-exports the first two), because the web date strip needs the same calendar arithmetic
- `SlotsDayReason` is defined in `packages/shared/src/booking/constants.ts` (5.1) rather than `types/booking.ts`,
  because the engine needs it before the response types exist

**5.2**
- **Perf measurement (acceptance "< 150 ms on seed data").** The dev database is a remote Neon branch with a
  230–330 ms round trip from this machine, so no lookup can finish in 150 ms wall time here. The lookup makes two
  sequential round trips (shop with hours + services + candidate staff in parallel, then time off + bookings in
  parallel). `slots-perf.db.test.ts` (`PERF=1`) pairs each of 20 warm lookups with a `SELECT 1` taken just before
  it, subtracts two round trips, and asserts the **median** server time < 150 ms (the p95 is dominated by jitter on
  the remote link). Run 2026-11-19 on a shop with 5 staff and 300 bookings: total p95 994 ms, server time median
  3.2 ms, p95 81 ms. The wall-clock check belongs to the deployed stack (Render and Neon in one region, 12.x)
- The shop query loads its hours with a `json_agg` subquery, so a lookup is 5 queries in 2 round trips
  (acceptance: at most 5)
- `AppDeps.now` (new, optional) pins the clock for slot and booking tests; production uses `new Date()`
- `paramsOr404` is now exported from `modules/shops/public-routes.ts` and reused by the slots route
- All seven Phase 5 error codes were added to `ERROR_CODES` in the 5.2 commit (the slots route needs two of them)

**5.3**
- `GET /bookings/:id` (spec: built in 5.4) shipped with 5.3, with its 401/403/404 tests, because the creation tests
  read a booking back to check stored prices
- "Taken or unavailable" on the in-transaction re-check runs the engine a second time without bookings
  (`computeDay(..., { ignoreBusy: true })`): a start that is valid without bookings is `SLOT_TAKEN`, otherwise
  `SLOT_UNAVAILABLE`. One extra query, only on the failure path
- The concurrency test passed 3 runs out of 3 locally (5 races per run, plus the any-staff race)

**5.4**
- With "Any available barber" the flow sends `staffId: null` (not the slot's first free staff), so the API's
  savepoint fallback to the next free barber still works
- Step 4 is kept in the URL (`step=4`) for Back/forward, but the flow shows step 3 until a slot is chosen, because
  the slot itself is never in the URL. `parseFlowParams` therefore no longer demotes step 4; the flow does
- The chosen slot is keyed to its date, barber and services instead of being cleared in an effect, so moving to
  step 4 (a URL change) keeps it, and any change of date, barber or services drops it
- Date and time helpers are in a new `lib/booking-format.ts` instead of `lib/format.ts`, to keep booking-only
  formatting (time zones, chips) apart from the generic money and duration helpers
- The staff avatar is `aria-hidden`, so each radio's accessible name is just the barber's name
- The action button lives in one bar: fixed at the bottom below 1024 px, inline under the step from 1024 px. On step 4
  it submits the confirm form through `form="booking-confirm-form"`

**5.5**
- `add-to-calendar-button.tsx` and `directions-link.tsx` are one file, `components/booking/booking-actions.tsx`
  (`AddToCalendarButton`, `DirectionsLink`); `directionsUrl()` and `icsFileName()` live in `lib/ics.ts`
- The `.ics` adds `CALSCALE:GREGORIAN`; folding never splits a multi-byte character (tested)
- `booking-success.test.tsx` has no `beforeEach` mock reset: with `mockClear()` or `mockReset()` before it, vitest 4
  fails the 403 test on a rejection the component handles (reproduced in isolation, 3 of 3 runs). Each test sets its
  own implementation instead

**5.6**
- Upcoming/Past are two links styled as a segmented control (`aria-current="page"`), not the shadcn `Tabs`
  component: each tab is a real URL (`/account/bookings?tab=past`), so Back, reload and deep links work and no new
  UI component was needed
- Reschedule and Cancel buttons with their dialogs live in one shared `booking-change-actions.tsx`, used by both the
  card and the detail page
- The reschedule dialog loads the shop (`GET /shops/:slug`) for the date strip and the barber list; a barber who no
  longer offers the booked services falls back to "Any available barber". If the shop is no longer public the dialog
  says the booking can't be moved
- Reschedule tries each free barber in a savepoint, like booking creation, when "any" is chosen
- `useMyBookings` uses 10 per page (`MY_BOOKINGS_PAGE_SIZE`)
- No separate `ownership.ts`: the owner check is `loadOwn()` in `bookings/service.ts` (404 unknown, 403 another customer), used by every `:id` route

**5.7**
- `BookAgainLink` is rendered directly by `BookingCard` and `BookingDetail` for finished bookings. A `pastAction`
  render-prop slot was tried first, but the pages are server components and cannot pass functions to client
  components
- `bookAgainHref` was built with the 5.4 flow helpers (its parsing tests shipped in the 5.4 commit)

**Live check (2026-11-19, local dev, real Neon, Chrome, `customer@demo.com`)**
- Full booking from the Fade Studio page (Haircut, any barber, Fri 20 Nov 11:00) → `/book/success/<id>`, status
  Confirmed (auto-confirm shop), barber picked by the API. **Time to book:** automation took 115 s wall time
  because of a screenshot and tool round trip per click. The app's own waiting was about 17 s (shop 5.2 s, two slot
  lookups 2.0 s and 2.4 s, `POST /bookings` 7.0 s), all remote-Neon latency at roughly 300 ms per round trip. With
  six or seven human clicks the 60 s target holds, but the booking request is slow on the remote dev database
  (Known issues). A human timing on the deployed stack is still open
- `.ics`: generation intercepted in the page (no file written to the machine): `text/calendar;charset=utf-8`, name
  `booking-fade-studio-2026-11-20.ics`, `DTSTART:20261120T060000Z` (11:00 Karachi), `STATUS:CONFIRMED`, every line
  ≤ 75 octets. Importing into Google Calendar is left to the human
- `/account` → `/account/bookings`; Upcoming and Past tabs; reschedule 11:00 → 11:30 (toast, stays Confirmed);
  cancel with a reason (moves to Past with Cancelled badge and Book again)
- 409: a conflicting booking for another customer was inserted while the flow sat on step 4. Confirm → back to step 3,
  slots refetched, 4:00 PM gone, focus on the slot heading, live region "That time was just taken"
- Also seen live: `BOOKING_OVERLAP` inline alert with a My bookings link (the demo customer had a seeded booking at
  that time), an empty day with "Next available: Mon 23 Nov", and a reload restoring services, barber and date
- Widths (fixed-width same-origin iframe, because the Chrome window could not be resized): 360, 768 and 1024 px with no
  horizontal scroll after the fixes below; 1280 px in the normal window. Dark mode checked at 1024 px
- The only Next.js dev issue was a hydration attribute mismatch from the ColorZilla browser extension
  (`cz-shortcut-listen` on `<body>`), not from the app
- The dev server and the browser disagreed on the clock (browser 07:54Z, server several hours earlier), so a booking that
  had started by browser time could still be offered by the server. The API's clock is the one that counts

**Fixes from the live check** (one `fix(web)` commit)
- The reschedule dialog and the booking flow at 360 px scrolled sideways: grid items kept the date strip's full width.
  Added `min-w-0` to the step section, `SlotPicker`, `DateStrip` and the dialog body
- Dark mode: green slot text on the dark card was about 3.4:1. Slots keep the green border and use `text-foreground`
  in dark mode (now about 17:1)
- Bottom bar: "View summary" wrapped under the price at 360 px; now "Summary" on one line

**Review fixes** (`fix(bookings): phase 5 review fixes`, review report `docs/reviews/phase-05-review.md`)
- Reschedule locks the customer row before the booking row (same order as create), so a parallel create and
  reschedule cannot both pass the overlap check (new parallel test)
- Booking cards and the detail page treat a booking as upcoming only when it is active **and** has not started
  (`isUpcoming`): started bookings still `pending`/`confirmed` show Book again, and the detail page hides Add to calendar
- Rescheduling to the same time with the same (or any) barber is a no-op: status kept, no event
- Date strip paging respects `prefers-reduced-motion`; its chevron buttons are 44 px
