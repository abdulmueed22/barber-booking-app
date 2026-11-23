# Phase 05 — Slots and booking — Review

| Field | Value |
|---|---|
| Phase | 05 — Slots and booking |
| Date | 2026-11-19 |
| Reviewer | `phase-reviewer` agent (separate context, read-only) |
| Base commit | `428f3cb` |
| Head commit | `bd12e95` |
| Spec | `docs/specs/phase-05-booking.md` |

## Verdict: PASS WITH NOTES

## Checks
| Check | Result |
|---|---|
| npm run lint | pass (eslint clean, Prettier: "All matched files use Prettier code style!") |
| npm run typecheck | pass (api, web, shared) |
| npm test | pass. api 476 passed, 2 skipped (the two `PERF=1` perf files), 45 files, DB tests on (`RUN_DB_TESTS=1`, concurrency test included). web 265 passed (52 files). shared 69 passed (8 files). 0 failed |

## Task conformance
| Task | Status | Notes |
|---|---|---|
| 5.1 | met | `slot-engine.ts` is pure (no `db`, no Express). Has the rules in the spec's order, the edge cases (DST, midnight, `[)`), about 22 engine tests plus a 25-pair `canTransition` table, and `sumServices` in paisa. MEMORY tracker still shows 5.1 as 🟡 (see Low) |
| 5.2 | met | Public route with `paramsOr404`, Zod, 120/min per-IP limiter and `no-store`. Mounted before `publicShopRoutes`. `bookingRules` was added to `PublicShop` and the Phase 4 test was updated. The perf deviation (median server time on remote Neon) is recorded in §8 |
| 5.3 | met | One transaction with a customer row lock, then LIMIT, OVERLAP, an engine re-check on `tx`, and a savepoint insert per free staff with a `23P01` fallthrough. Events fire after commit and are safe if they throw. The concurrency test runs in the normal suite and passes |
| 5.4 | met | URL state with push/replace, 409 handling with refetch and focus, one live region, all the required states. Deviations are recorded |
| 5.5 | met | `.ics` follows RFC 5545 (escaping, 75-octet folding, CRLF). Directions link is a plain URL. 400/403/404 show "Booking not found" |
| 5.6 | met (with notes) | All five routes and the ownership check in the service. Every rule tested, and `roles.db.test.ts` is table-driven over every route. Two Medium issues below |
| 5.7 | partly met | `bookAgainHref` and the step 3 jump work. But past bookings still in `pending`/`confirmed` get no Book again link (see Medium) |

## Findings

### [Medium] Reschedule does not lock the customer, so the "no overlapping bookings" rule can be raced
- **Where:** apps/api/src/modules/bookings/service.ts:282-286 (compare `create` at :155-166)
- **Problem:** ARCHITECTURE §8 says a customer "never [holds] two overlapping active bookings at any shop". `create` makes this safe by locking the customer's `users` row first. `reschedule` only locks the booking row (`repo.lockBooking(tx, id)`) before `hasCustomerOverlap`. The exclusion constraint is per staff, not per customer, so it does not help. Two parallel requests from the same customer can both pass the overlap check and commit overlapping bookings, for example a reschedule plus a create, or two reschedules of different bookings to the same time at different shops or barbers.
- **Evidence:** `await db.transaction(async (tx) => { await repo.lockBooking(tx, id); if (await repo.hasCustomerOverlap(tx, customerId, …, id)) …` has no `repo.lockCustomer`.
- **Fix:** Call `await repo.lockCustomer(tx, customerId)` first in the reschedule transaction, before `lockBooking`. That gives the same lock order as `create` and avoids deadlocks. Optionally add a parallel create + reschedule test.

### [Medium] Past bookings still `pending`/`confirmed` show "Changes close…" instead of Book again
- **Where:** apps/web/src/components/booking/booking-card.tsx:17,74 and booking-detail.tsx:54,151-153
- **Problem:** The Past tab includes bookings whose start has passed but whose status is still active. Spec 5.6 rule 1 says this, and the API test "passed pending bookings" covers it. Until Phase 6 marks them completed, every finished appointment is in this state. Both components decide what to show from `status` alone (`active = pending || confirmed`). So these Past cards render `BookingChangeActions`, which only prints "Changes close 2 hours before the start." Spec 5.6 UI says "Past actions: **Book again** and **View**", and 5.7 says the link appears on past booking cards. The detail page also still offers **Add to calendar** for an appointment that is over.
- **Evidence:** `{active ? <BookingChangeActions booking={booking} /> : <BookAgainLink booking={booking} />}` with `const active = booking.status === 'pending' || booking.status === 'confirmed';`
- **Fix:** Treat a booking as upcoming only when it is active **and** `Date.parse(startsAt) >= Date.now()`. One alternative is a `tab` prop from `MyBookings`. Another is an `isUpcoming` flag from the API. Then show Book again for everything else, and hide Add to calendar on the detail page for past bookings. Add a card test for a passed `confirmed` booking.

### [Low] `ownership.ts` / `assertBookingCustomer` not created and not recorded
- **Where:** apps/api/src/modules/bookings/service.ts:216-221
- **Problem:** Spec 5.6 lists `ownership.ts` with `assertBookingCustomer(booking, userId)`. The check exists as `loadOwn` in the service, so behaviour is correct. But the deviation is not in §8 *Implementation notes*.
- **Fix:** Add one line to §8 under 5.6, or extract the helper.

### [Low] Rescheduling to the current time resets a confirmed booking to `pending`
- **Where:** apps/api/src/modules/bookings/service.ts:296-302. Slots come from `rescheduleSlots` with `excludeBookingId`
- **Problem:** The booking's own current start is offered as a slot. Choosing it (same time, same barber) at a manual-confirm shop turns a `confirmed` booking back into `pending` and fires `rescheduled`, with no real change.
- **Fix:** If `startsAt` and the staff are unchanged, return the detail without updating. Or answer 409/400. Or hide the current slot in the dialog.

### [Low] Date strip paging ignores `prefers-reduced-motion`; paging buttons are below 44 px
- **Where:** apps/web/src/components/booking/date-strip.tsx:33, 38-47, 86-95
- **Problem:** `el.scrollBy({ …, behavior: 'smooth' })` forces smooth scrolling in JS. The CSS `motion-reduce:scroll-auto` does not override an explicit `behavior`. The chevron buttons use `size="icon"` with no `size-11`, so they are probably 36 px, below the 44 px touch-target rule. They are only shown from `sm` up.
- **Fix:** Use `behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'`, and add `className="size-11"`.

### [Low] MEMORY tracker shows 5.1 as in progress
- **Where:** docs/MEMORY.md:99
- **Problem:** `- 🟡 5.1 Slot engine + unit tests`, while 5.2–5.7 are ✅ and the spec is `Implemented`.
- **Fix:** Tick it ✅ when recording the review.

## Good practices worth keeping
- The race handling has layers: a customer row lock, an engine re-check on the same `tx`, and a per-staff savepoint that catches only `23P01` on `no_staff_overlap`. The global `23P01` → `SLOT_TAKEN` mapping stays as a safety net. A real parallel test covers both the single-staff and the any-staff race.
- `roles.db.test.ts` is table-driven over every `/bookings*` route (401, 403 for barber and admin, 403 for another customer). Following the Phase 3 lesson this way means a new route cannot quietly skip the role and ownership cases.
- `toSummary`/`toDetail` strip `customerId` and `autoConfirm` explicitly, and a test asserts that the customer id never appears in the body.

## Fixes applied

Commit `31020b5` (`fix(bookings): phase 5 review fixes`). No Critical or High findings; both Medium and four Low
findings were fixed anyway.

## Re-review

`phase-reviewer` on `bd12e95..31020b5`, 2026-11-23.

**Verdict: PASS WITH NOTES**

| Check | Result |
|---|---|
| npm run lint | pass |
| npm run typecheck | pass (api, web, shared) |
| `vitest run src/modules/bookings` (apps/api) | 50 passed, 0 skipped (DB tests on, incl. the two new tests) |
| `vitest run src/components/booking src/lib` (apps/web) | 120 passed |

| # | Finding | Status |
|---|---|---|
| 1 | [Medium] Reschedule does not lock the customer | Fixed: `lockCustomer` then `lockBooking` (same order as create); parallel create + reschedule test passes |
| 2 | [Medium] Past active bookings show "Changes close…" | Fixed: `isUpcoming()` used by card and detail; Add to calendar only when upcoming; tests added |
| 3 | [Low] ownership.ts deviation not recorded | Fixed: noted in spec §8 |
| 4 | [Low] Same-time reschedule resets to pending | Fixed: early no-op after ownership and window checks; DB test |
| 5 | [Low] Date strip motion and 44 px chevrons | Fixed |
| 6 | [Low] MEMORY tracker shows 5.1 in progress | Not fixed at `f3245c8`; fixed in the docs commit that closes the phase |

No new problems were introduced by the fix diff.
