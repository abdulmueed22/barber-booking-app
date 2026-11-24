# Phase 08 — Notifications — Review

| Field | Value |
|---|---|
| Phase | 08 — Notifications (plus deferred task 2.6, email verification) |
| Date | 2026-11-24 |
| Reviewer | `phase-reviewer` agent (separate context, read-only) |
| Base commit | `c0a2cee` |
| Head commit | `599ef04` |
| Final verdict | **PASS WITH NOTES** |

---

## Verdict: PASS WITH NOTES

## Checks
| Check | Result |
|---|---|
| npm run lint | pass (eslint clean, Prettier: "All matched files use Prettier code style!") |
| npm run typecheck | pass (api, web, shared) |
| npm test | pass. The full run had 2 failures caused by the environment, not by this phase. Re-running those files alone: 2 files, 21 tests, all pass. Full run totals: API 743 passed, 2 failed, 17 skipped (64 files passed, 2 failed). Web 392/392. Shared 88/88 |

**About the 2 failures.** While my `npm test` ran, a second `vitest run` was already going against the same database. It was started by `npx` at 12:55, PID 22192, before my run began at 13:02. That run caused the failures:
- `seed.db.test.ts` saw users that the other run had created: `{ customer: 12, barber: 7, admin: 2 }` instead of `{ admin: 1, barber: 7, customer: 10 }`.
- `my-reviews.db.test.ts` got a 500 from `createShopFor` in `beforeAll` while the other run's seed test was truncating tables.

Once the other process had exited, `npx vitest run src/db/seed.db.test.ts src/modules/reviews/my-reviews.db.test.ts` passed: "Test Files 2 passed, Tests 21 passed". If you want a clean record, re-run the whole suite once with no other test run active. The DB suite takes about 35 minutes on Neon.

## Task conformance
| Task | Status | Notes |
|---|---|---|
| 8.1 | met | `lib/email.ts` has console, resend and smtp providers plus a memory sender. Env rules and tests are in place. Templates escape every value. `EMAIL_COLORS` is the only place hex values are copied. Forgot-password no longer waits for the email to send. The reset link is emailed |
| 8.2 | met | The notifier queues each job with `setImmediate` and has `drain()`. The who-hears-what matrix is implemented and tested, including the admin-cancel case (recorded in Implementation note 4). One failed send does not stop the others. `ShopEvents` exists. `server.ts` wires the notifier and drains it on shutdown |
| 8.3 | met | Three routes with `authenticate`, `authorize` for all three roles, `noStore` and Zod validation. Ownership (`NOT_OWNER`) is checked in the service. Mark-read is idempotent and `unreadCount` stays global. The bell has loading, empty and error states, an optimistic update, a context live region and badge 9+. The API tests include a 403 for another user's row |
| 8.4 | met | The claim is a single statement using `FOR UPDATE OF b SKIP LOCKED` plus a guard. The secret is compared as SHA-256 digests with `timingSafeEqual`, behind a rate limit of 10/min. Partial index migration 0006 is added. `moveBooking` clears both reminder stamps. `cron.yml` skips cleanly when `API_URL` is not set. Local `node-cron` runs only in development |
| 2.6 | met | Token table, plus a migration that marks existing users verified. Verify uses a guarded UPDATE inside a transaction. Resend invalidates old tokens and is limited to 3 per hour per user. `POST /bookings` returns 403 `EMAIL_NOT_VERIFIED` before any slot work. Seed users are verified. The banner, the verify page states and the booking confirm step are handled |

## Findings
### [Low] A reminder can be sent for a booking cancelled between claim and send
- **Where:** apps/api/src/modules/jobs/reminders-service.ts:32-36
- **Problem:** `sendOne` reloads the booking after the claim but never checks its status. If a customer or barber cancels after the claim commits but before the send, the customer still gets "Reminder: your booking…" for a cancelled visit. The window is short, but the data needed to prevent it is already loaded.
- **Evidence:** `if (!booking || !parties?.customer) throw new Error('booking_or_customer_missing');` with no check on `booking.status`.
- **Fix:** Skip the send (and do not count it as failed) when `booking.status !== 'confirmed'`.

### [Low] The 24 h reminder says "tomorrow" even when it goes out late, against spec rule 4
- **Where:** apps/api/src/modules/notifications/templates/reminder.ts:25,38. Window: apps/api/src/modules/jobs/repository.ts:31-32
- **Problem:** The 24 h claim covers any start time in `(now+1h, now+24h]`. After an outage, a cold start or a delayed GitHub schedule, a booking 3 hours away still gets "Reminder: your booking tomorrow at …", even when it is today. This also means 8.4 rule 4 ("a missed 24 h window is skipped, not sent late") is not literally met. It is not recorded in Implementation notes. Rule 2 of the spec sets this same window, so the spec contradicts itself here.
- **Evidence:** `subject: input.window === '24h' ? \`Reminder: your booking tomorrow at ${time}\` : …`
- **Fix:** Either narrow the 24 h window (for example `starts_at > now + 23h`) so late runs skip it, or word the subject by date ("today at" or "tomorrow at", worked out in the shop time zone). Record the choice in the spec's Implementation notes.

### [Low] Weak assertion in the wiring test
- **Where:** apps/api/src/modules/bookings/bookings-events.db.test.ts:59
- **Problem:** `expect(calls).toBeLessThanOrEqual(2)` always holds, so it checks nothing. The real check is the 201 with a timeout, so the test still means something, but this line is noise.
- **Fix:** Remove it, or assert the job is still pending (for example, `drain()` has not settled within a short race).

## Good practices worth keeping
- The reminder claim is a single UPDATE … `FOR UPDATE SKIP LOCKED` with the outer `IS NULL` guard and an injected clock. It is covered by "running twice" and "two parallel runs" tests against the real database.
- The notifier queues work after commit, logs failures by name only (no address, no body), and gives tests and shutdown a deterministic `drain()`.
- Verify tokens are used with one guarded `UPDATE … RETURNING`. The verify page sends a POST on mount, so link scanners and prefetch cannot use up the token. It also sets `referrer: 'no-referrer'`.

Key files reviewed:
- F:\barber-booking-app\apps\api\src\modules\notifications\notifier.ts
- F:\barber-booking-app\apps\api\src\modules\jobs\repository.ts
- F:\barber-booking-app\apps\api\src\modules\jobs\reminders-service.ts
- F:\barber-booking-app\apps\api\src\modules\auth\service.ts
- F:\barber-booking-app\apps\api\src\lib\email.ts
- F:\barber-booking-app\apps\web\src\components\layout\notification-bell.tsx
- F:\barber-booking-app\apps\web\src\components\auth\verify-email-view.tsx
- F:\barber-booking-app\.github\workflows\cron.yml

---

## Build-session test record (main session, for context)

The builder's own full API run (started before the review) overlapped the reviewer's run on the same Neon database and
showed 4 failures (`seed.db.test.ts` ×2 and `notifications.db.test.ts` ×2: rows truncated by the other run's seed test):
755 passed, 4 failed, 3 skipped. After both runs ended, those two files passed alone (17/17). No Critical or High
findings, so no fixes and no re-review were needed.
