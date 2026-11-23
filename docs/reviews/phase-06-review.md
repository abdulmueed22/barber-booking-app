# Phase 06 — Barber booking management — Review

| Field | Value |
|---|---|
| Phase | 06 — Barber booking management |
| Date | 2026-11-23 |
| Reviewer | `phase-reviewer` agent (separate context, read-only) |
| Base commit | `3927bc2` |
| Head commit | `5c83189` |
| Spec | `docs/specs/phase-06-barber-bookings.md` |

## Verdict: CHANGES REQUIRED

## Checks
| Check | Result |
|---|---|
| npm run lint | pass (eslint clean, "All matched files use Prettier code style!", exit 0; run at HEAD 16:39) |
| npm run typecheck | pass (api, web, shared `tsc --noEmit`, exit 0; run at HEAD 16:40) |
| npm test | pass. api: 51 files passed, 2 skipped (the opt-in `PERF=1` perf suites); 574 tests passed, 2 skipped. web: 61 files, 334 passed. shared: 9 files, 75 passed. 0 failed. DB tests ran because `RUN_DB_TESTS=1` is set in the git-ignored `.env`. |

About the test numbers: they come from the full run in `F:\claude-tmp\claude\ad97fc5e6a9b3a89\54779e54-e3c4-4fba-ba62-4eba4d483720\scratchpad\final-test.txt`, not from a fresh run. I started a fresh run myself, but it did not finish: the api suite takes about 24 minutes against the remote DB. The saved run still matches HEAD:
- The api suite ran at 16:03. The only api code is in commits up to `829421d` (16:01). After that, `7565536` changed only two web files and `5c83189` changed only docs.
- The web suite ran at 16:27, after the `7565536` fix.

## Task conformance
| Task | Status | Notes |
|---|---|---|
| 6.1 | partly met | All routes, rules, guarded `setStatus`, ownership in the service (`loadOwned`: 404 then 403 NOT_OWNER), events after the change, LIKE escaping, explicit columns, and the role/ownership table over every route are in place. Route-level 400 tests are missing for `GET /:id`, the confirm/complete/no-show routes and `GET /calendar` (see finding). The change to the "parallel customer cancel" test is recorded in the implementation notes. |
| 6.2 | met | Calendar, sheet, dialogs and the optimistic hook with rollback are in place and tested. Loading, error with Retry, agenda below 768 px, reduced motion and focus rings are all there. The file merges (`time-grid.tsx`) are recorded. |
| 6.3 | met | Filters live in the URL. Search waits for 2 characters and debounces 300 ms. Table and cards, both empty states and the error state are tested. |
| 6.4 | partly met | All service rules, savepoint per staff, `23P01` trying the next barber, and the walk-in removing the public slot (tested through `/shops/:id/slots`) are in place. No route test checks a 400 VALIDATION_ERROR for a bad walk-in body (see finding). |
| 6.5 | met | Numbers are checked against raw SQL, the week starts Monday in the shop zone, and pending shops return zeros. The 4-query change and the missing `loading.tsx` are recorded. |

## Findings
### [High] No route-level validation (400) tests for several routes
- **Where:** `F:\barber-booking-app\apps\api\src\modules\barber-bookings\barber-roles.db.test.ts`, `F:\barber-booking-app\apps\api\src\modules\barber-bookings\walk-in.db.test.ts`, `F:\barber-booking-app\apps\api\src\modules\barber-bookings\barber-bookings.db.test.ts`
- **Problem:** The phase checklist asks for a happy path, validation, 401 and 403 test on every route. `VALIDATION_ERROR` is asserted in only two places: the list query (`barber-bookings.db.test.ts:209-215`) and the cancel body (`barber-actions.db.test.ts:162-167`). These routes have no 400 test:
  - `POST /barber/bookings/walk-in` with a bad body (empty `serviceIds`, an unknown key while `.strict()` is on, a non-ISO `startsAt`)
  - `GET /barber/bookings/calendar` with a bad `date` or `view`
  - `GET /barber/bookings/:id`, `/:id/confirm`, `/:id/complete` and `/:id/no-show` with a malformed id

  The shared schema test does not cover this either: `createWalkInSchema` has one test, "defaults staffId to null" (`packages/shared/src/schemas/barber-booking.test.ts:62`), and no rejection case.
- **Evidence:** `grep -rn "VALIDATION_ERROR" apps/api/src/modules/barber-bookings/` returns only `barber-actions.db.test.ts:167` and `barber-bookings.db.test.ts:213`. The walk-in 400 test (`walk-in.db.test.ts:190`) checks SERVICE_UNAVAILABLE / STAFF_UNAVAILABLE, which come from the service, not from Zod.
- **Fix:** Add a `400 for a malformed id` case to the table in `barber-roles.db.test.ts` for routes with `takesId`, for example `/api/v1/barber/bookings/not-a-uuid`. Add `400 VALIDATION_ERROR` cases for the walk-in body (empty `serviceIds`, an extra key, a bad `startsAt`) and for `calendar?date=2030-13-01` and `view=month`.

### [Low] Implementation note gets the calendar query count wrong; the shop is loaded twice
- **Where:** `F:\barber-booking-app\apps\api\src\modules\barber-bookings\service.ts` (`calendar`: `getOwnShop`, then `loadOwnShopForSlots`, then `rangeBookings` + `rangeTimeOff`, then `calendarStaff`). `createWalkIn` loads the shop the same way. The note is at `F:\barber-booking-app\docs\specs\phase-06-barber-bookings.md:697-698`.
- **Problem:** The note says "4 queries in 2 round trips". The code runs 5 queries in 4 sequential round trips, so spec rule 4 ("at most 4 queries") is exceeded and the record does not say so.
- **Fix:** Have `loadOwnShopForSlots` look the shop up by owner (or return status and id), so `getOwnShop` is not needed. Or correct the implementation note.

### [Low] Optimistic rollback can undo a parallel action on another booking
- **Where:** `F:\barber-booking-app\apps\web\src\lib\queries\barber-bookings.ts:141-153`
- **Problem:** `onMutate` saves whole caches. If action A is still in flight when action B (on another booking) fails, B's `onError` restores a snapshot that does not have A's change. A's badge then jumps back until the `onSettled` refetch arrives. The data is never wrong for long, but the UI flickers.
- **Fix:** On error, put back only the failed booking's previous value (keep `vars.booking` and `patchBookingEverywhere(queryClient, id, () => vars.booking)`) instead of restoring whole caches.

## Good practices worth keeping
- Ownership is checked in the service (`loadOwned`: unknown id gives 404, another shop gives 403 NOT_OWNER). The role test is one table over every `/barber/bookings*` and `/barber/dashboard` route, covering 401, customer 403, admin 403, NOT_OWNER and 404.
- Status changes use one guarded `UPDATE ... WHERE status = :from`, and a lost race answers 409 with the new status in `details`. `barberActions` and `assertBarberAction` share one `actionError`, so the UI's allowed actions always match the server.
- Each walk-in insert runs in its own savepoint, and a `no_staff_overlap` violation moves on to the next free barber. The exclusion constraint stays the final guard against double booking.

## Fixes applied

Commit `4799db9` `fix(barber-bookings): phase 6 review fixes`:
- [High] 400 `VALIDATION_ERROR` tests: malformed id on every id route (role table), bad walk-in bodies, bad calendar
  date or view, and shared-schema rejection tests
- [Low] A failed optimistic action restores only its own booking; the new test fails on the old whole-cache rollback
- [Low] The calendar query-count note in the spec is corrected (5 queries in 4 round trips); the double shop lookup
  stays as a note

## Disputed findings

None.

## Re-review

Reviewer run on `git diff 5c83189..4799db9`, 2026-11-23.

### Verdict: PASS WITH NOTES

Re-review of Phase 6 after the fix commit `4799db9` (`git diff 5c83189..HEAD`). The only remaining note is a Low item that is now recorded in the spec. Nothing blocks the phase.

| Check | Result |
|---|---|
| npm run lint | pass (ESLint clean, "All matched files use Prettier code style!", exit 0) |
| npm run typecheck | pass (api, web and shared `tsc --noEmit`, exit 0) |
| npm test | pass, partly re-run. shared: 9 files, 77 passed (was 75). web: 61 files, 335 passed (was 334). api: I re-ran only the 3 changed DB test files (`barber-roles`, `walk-in`, `barber-bookings` `.db.test.ts`) against the real DB: 3 files, 62 passed, 0 skipped. The full api suite takes about 24 minutes, so I did not re-run it. The fix commit changes no api source code, only those three test files, so the earlier full run (574 passed) still holds for everything else. |

| # | Finding | Status |
|---|---|---|
| 1 | [High] Missing route-level 400 tests | Resolved: malformed-id case in the role table for every id route; walk-in body, calendar query and shared-schema rejection tests; all pass against the real DB |
| 2 | [Low] Calendar query count note was wrong | Resolved by correcting the note; the double shop lookup remains as a recorded Low |
| 3 | [Low] Optimistic rollback could undo a parallel action | Resolved: `onError` restores only the failed booking; the test would fail on the old code |

Remaining note:
- **[Low] The calendar and walk-in still load the shop twice (recorded).** `service.ts` `calendar` and `createWalkIn` call `getOwnShop`, then `loadOwnShopForSlots`, so the calendar goes one query over spec rule 4. Fix later by having `loadOwnShopForSlots` look the shop up by owner and return its status and id.
