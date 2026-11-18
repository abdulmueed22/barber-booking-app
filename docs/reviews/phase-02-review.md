# Phase 02 — Authentication and RBAC — Review

| Field | Value |
|---|---|
| Phase | 02 — Authentication and RBAC |
| Date | 2026-11-18 |
| Reviewer | `phase-reviewer` agent (separate context, read-only) |
| Base commit | bd6c9617965e3897a4d0ab3ce640a73d637eef22 |
| Head commit | ba24bcf |
| Spec | `docs/specs/phase-02-auth.md` |

## Verdict: CHANGES REQUIRED

This verdict comes only from the verdict rule that any failing check blocks. `npm test` failed in my run. I found no Critical or High problem in the code. The failures come from slow database connections (evidence below). If `npm test` passes in full on a stable connection (CI or a re-run), the verdict becomes **PASS WITH NOTES** with the findings below.

## Checks
| Check | Result |
|---|---|
| npm run lint | pass (eslint clean, Prettier: "All matched files use Prettier code style!") |
| npm run typecheck | pass (api, web, shared) |
| npm test | **fail**. api: 2 failed, 146 passed (148), took 357 s. web: 78 passed. shared: 34 passed |

**Why the tests failed (environment, not code):**
- Both failures were in `apps/api/src/modules/auth/password-reset.db.test.ts`. One was `forgot returns the same 202 for an unknown email and delivers nothing` (expected 202, got 500).
- I re-ran that file alone and got a different set of 3 failures: a 30 s timeout on `reset revokes all refresh tokens`, and `expected 500 to be 201` on `registerUser()` in two other tests. Results that change between runs point to flakiness.
- A probe of the Neon `DATABASE_URL` with raw `pg` (`select 1` 15 times) took between 236 ms and 10,425 ms. The first connection took 10.4 s, which is over `connectionTimeoutMillis: 10_000` in `apps/api/src/db/client.ts`. That gives exactly these 500s.
- The api unit project alone passes (14 files, 80 tests).
- The failures still need to be cleared by a green run before the phase is closed.

## Task conformance
| Task | Status | Notes |
|---|---|---|
| R1/R2 | met | `serializeError` cuts the message at `\nparams:` and has a test. Seed `Math.min(..., now)` has a DB test. MEMORY Known issues entries removed |
| 2.1 | met | All 5 routes, `.strict()` schemas, admin role rejected, HMAC-hashed rotating refresh tokens, `FOR UPDATE` + 30 s reuse interval, `23505` → `EMAIL_TAKEN` caught in the service, explicit `publicUserColumns`, `no-store`. Every spec test exists, plus extras (current role on refresh, hash-only storage) |
| 2.2 | met | `authenticate`, `optionalAuth` and `authorize` as specified, including 401-not-403 without a user. Limiters are created per app with draft-8 headers and the standard error shape. Tests cover 401, 403 for customer and barber, 429 with Retry-After, a separate counter per IP and per route |
| 2.3 | met (visual check open) | Forms, hooks, header and menu match the spec. Tokens only: no raw hex or off-palette Tailwind found in components. lucide icons. `motion-reduce:animate-none`. Labels and `aria-describedby` are present. The 360/768/1024/1440 px browser check was not done; it is recorded in spec §8 *Not checked* |
| 2.4 | met | `proxy.ts` and `proxy-auth.ts` (jose, HS256, iss/aud, refresh with 3 s timeout, Set-Cookie forwarded and request cookie rewritten). `requiredRoleFor` has boundary matching. `apiFetch` refreshes once, shares one in-flight refresh, and does not retry on the server. `/403`, 404 and placeholders exist. ARCHITECTURE §4 and §6 are updated |
| 2.5 | met | Same 202 body for every email, `invalidateResetTokens`, 32-byte token, 30 min TTL, atomic `consumeResetToken`, `revokeAllForUser` on reset, `referrer: no-referrer`, the production stub does not log the URL. All spec tests exist |
| 2.6 | deferred | Marked ⏭ to Phase 8 in the spec and MEMORY |

## Findings

### [Medium] The 30 s reuse interval still accepts a rotated token after logout or password reset
- **Where:** `apps/api/src/modules/auth/service.ts:117` and `apps/api/src/modules/auth/repository.ts:128`
- **Problem:** A rotated token counts as a "harmless race" only on `replaced_by_id is not null and revoked_at > now() - 30 s`. Nothing checks that its successor is still active. `revokeToken` (logout) and `revokeAllForUser` (password reset, reuse detection, and 9.3 deactivation later) only touch rows where `revoked_at IS NULL`, so the rotated row keeps its rotation timestamp. Example: the user refreshes token A into B at T, then logs out or resets the password at T+5 s. Anyone holding A can still call `/refresh` until T+30 s and gets a brand-new session that is not linked to the chain. This weakens spec 2.5 rule 2 ("logs out every device") and logout for that window.
- **Evidence:** `if (token.revokedAt && !token.inReuseInterval) { …reuse… }` falls through to issuing a session whenever `inReuseInterval` is true. `inReuseInterval` is ``coalesce(${refreshTokens.replacedById} is not null and ${refreshTokens.revokedAt} > now() - make_interval(...), false)`` and never looks at the successor row.
- **Fix:** Only use the grace path while the successor is still active. For example, left-join `refresh_tokens` on `replaced_by_id` and require `successor.revoked_at is null` in `inReuseInterval`. Add DB tests: "rotated token within 30 s returns 401 after logout" and "…after password reset".

### [Low] `updatePassword` does not update `users.updated_at`
- **Where:** `apps/api/src/modules/auth/repository.ts:210`
- **Problem:** There is no `updated_at` trigger in `migrations/0001_tables.sql`. `touchLastLogin` sets `updatedAt: sql\`now()\`` by hand, but `updatePassword` does not, so a password change leaves `updated_at` stale.
- **Fix:** `.set({ passwordHash, updatedAt: sql\`now()\` })`.

### [Low] Forgot-password response time reveals whether an email is registered
- **Where:** `apps/api/src/modules/auth/service.ts:162-177`
- **Problem:** An unknown or inactive email returns after one SELECT. A known email also runs a transaction with an UPDATE and an INSERT, then delivery. The body is identical, but the timing difference (much larger on Neon) weakens the acceptance criterion "The forgot response never reveals whether an email is registered".
- **Fix:** Return 202 immediately and do the token work without awaiting it (log its errors), or pad to a fixed minimum duration.

### [Low] Network-error message differs from the spec and is not recorded as a deviation
- **Where:** `apps/web/src/lib/form-errors.ts:17-18`
- **Problem:** Spec 2.3 says `NETWORK_ERROR` or 500 → "Something went wrong. Please try again." The code shows "Could not reach the server. Check your connection and try again." The new text is arguably better, but it is not listed in §8 *Implementation notes*.
- **Fix:** Record it in §8, or use the spec text.

## Good practices worth keeping
- Expiry and the reuse interval are computed with the database clock (`now()` in SQL) while the row is locked with `FOR UPDATE`, and the parallel-refresh test really sends two concurrent requests.
- `serializeError` logs only known-safe fields and has a test proving Drizzle params, such as password hashes, never reach the logs.
- `safeNext` and `postAuthTarget` block open redirects (`//`, `/\`, control characters, guest-only pages) and check the role before following `next`.

## Disputed findings

### [Low] `updatePassword` does not update `users.updated_at`
Not fixed, because `updated_at` is already refreshed. Every table's `updatedAt` column is declared with
`.$onUpdate(() => new Date())` in `apps/api/src/db/schema/columns.ts`, and Drizzle applies that on every `update()`
that does not set the column. The new DB test `reset updates users.updated_at` (in `password-reset.db.test.ts`)
sets `updated_at` back one day, runs a reset, and checks it is now current. It passes.

## Fixes (main session)

| Finding | Action |
|---|---|
| [Medium] Reuse interval after logout or reset | Fixed. `inReuseInterval` also requires the successor row to be active (`exists (... successor.revoked_at is null)`). New DB tests: `rotated token within 30 s returns 401 after logout`, `rotated refresh token within 30 s returns 401 after password reset`. The existing in-window and parallel-refresh tests still pass |
| [Low] `updated_at` | Disputed (above), with a new test |
| [Low] Forgot-password timing | Left as a note. Task 8.1 adds real email delivery, which is the natural point to move token creation and delivery off the request path |
| [Low] Network-error message | Recorded in spec §8 item 15 |
| Flaky DB tests | Pool `connectionTimeoutMillis` raised from 10 s to 20 s in `db/client.ts` (cold Neon connections took up to 10.4 s). The health ping keeps its own 2 s limit |

## Re-review

| Field | Value |
|---|---|
| Date | 2026-11-18 |
| Range | `ba24bcf..34cdfd3` |
| Reviewer | `phase-reviewer` agent (separate context, read-only) |

## Verdict: PASS WITH NOTES

All the checks pass. The previous Medium finding is fixed and has DB tests. The `updated_at` dispute holds. The remaining notes are Low and do not block.

## Checks
| Check | Result |
|---|---|
| npm run lint | pass on the reviewed commit. `eslint` exits 0 and Prettier passes on every tracked file. In the working tree, `prettier --check` fails only because of the untracked `.vscode/settings.json`, which is not part of 34cdfd3 (see Low note) |
| npm run typecheck | pass (api, web, shared) |
| npm test | pass. api 151/151 in 21 files (230 s, real Neon DB tests ran: 148 before plus the 3 new ones), web 78/78, shared 34/34, exit code 0 |

The working-tree code is the same as HEAD 34cdfd3. Only `docs/MEMORY.md`, `.vscode/` and the phase 3 spec differ, so the results apply to the reviewed commit.

## Task conformance (re-review items)
| Item | Status | Notes |
|---|---|---|
| 1. Failing `npm test` | met | Full suite is green, including `password-reset.db.test.ts`. `connectionTimeoutMillis` went from 10 s to 20 s in `apps/api/src/db/client.ts:14`. The health ping still has its own 2 s limit |
| 2. [Medium] Reuse interval after logout or reset | fixed | `apps/api/src/modules/auth/repository.ts:128-138`: `inReuseInterval` now also needs `exists (select 1 from refresh_tokens successor where successor.id = "refresh_tokens"."replaced_by_id" and successor.revoked_at is null)`. The correlation is correct: the inner table is aliased `successor`, so `"refresh_tokens"` points to the outer locked row. When the successor has been revoked, the old token goes to the reuse branch in `service.ts:117`, gets `revokeAllForUser` and a 401. New tests: `auth.db.test.ts` "rotated token within 30 s returns 401 after logout" and `password-reset.db.test.ts` "rotated refresh token within 30 s returns 401 after password reset". Both passed. The existing in-window and parallel-refresh tests still pass |
| 3. [Low] `updatePassword` / `updated_at` | dispute holds, finding withdrawn | `apps/api/src/db/schema/columns.ts:12-15` declares `updatedAt` with `.$onUpdate(() => new Date())`, which Drizzle applies to every `update()` that does not set the column. The new test "reset updates users.updated_at" moves the value back one day and checks that it is current after a reset. It passes |
| 4. [Low] Network-error message | met | Recorded as item 15 of spec §8 in `docs/specs/phase-02-auth.md` |
| 5. [Low] Forgot-password timing | non-blocking | Left as a note, with the plan to move token work off the request path in 8.1. It is Low, so it does not block the phase |

## Findings

### [Low] Reuse detection now also fires for a stale token that races a logout
- **Where:** `apps/api/src/modules/auth/service.ts:117-119` together with the new `inReuseInterval` in `repository.ts:128-138`
- **Problem:** This side effect is intended, but it should be known. A request carrying the pre-rotation token that arrives after the user logged out on the same browser (within 30 s of the rotation) now takes the theft branch. That branch runs `revokeAllForUser`, which ends the user's sessions on every other device, and it logs `refresh_token_reuse`. Before the fix, the same request got a new session. Ending everything is the safer failure, but a normal logout race can now sign the user out of their phone and write a false theft warning.
- **Fix:** No change is needed for this phase. If false warnings become noisy, the code could tell "successor revoked by logout or reset" apart from "token reused long after rotation" and return a plain 401 for the first case without the global revoke. Otherwise, record this behaviour in spec §8.

### [Low] Untracked `.vscode/settings.json` breaks `npm run lint` locally
- **Where:** `.vscode/settings.json` (untracked, not in `.gitignore` or `.prettierignore`)
- **Problem:** `prettier --check .` reports "Code style issues found" for this file. It is not part of the reviewed commit, but anyone with the folder sees lint fail.
- **Fix:** Add `.vscode/` to `.gitignore` and `.prettierignore`, or format the file.

### [Low] Forgot-password timing (carried over, unchanged)
- **Where:** `apps/api/src/modules/auth/service.ts:162-177`
- **Problem and fix:** Same as the previous report. It is planned for 8.1 and does not block.

No new Critical, High or Medium problems come from the diff. It changes only the pool timeout, the reuse-interval SQL, three DB tests and spec §8.

## Good practices worth keeping
- The reuse-interval fix runs entirely in SQL on the row locked with `FOR UPDATE`, so it uses the database clock and adds no extra round trip.
- The dispute about `updated_at` was answered with a regression test instead of an argument.
