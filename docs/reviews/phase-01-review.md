# Phase 01 — Database — Review

| Field | Value |
|---|---|
| Phase | 01 — Database |
| Date | 2026-11-17 |
| Reviewer | `phase-reviewer` agent (separate context, read-only), quick review at the human's request |
| Base commit | ecc1ed601961674490cb94769480eac0a2670c4f |
| Head commit | a9310c5 |

## Verdict: PASS WITH NOTES

## Checks
| Check | Result |
|---|---|
| npm run lint | pass (ESLint clean, Prettier clean) |
| npm run typecheck | pass (api, web, shared) |
| npm test | pass. api 64/64 (13 files, including the DB tests against Neon with RUN_DB_TESTS=1), web 13/13, shared 25/25. 0 failed |

## Task conformance
| Task | Status | Notes |
|---|---|---|
| 1.1 | met | Drizzle client with `casing: 'snake_case'`, `Db`/`DbTx`/`DbOrTx` types, migrate runner logs only the error message (never the URL), `0000_extensions.sql`, unit and db Vitest projects (db has `fileParallelism: false`), `withRollback` helper, CI migrate step plus drift check, actions bumped. Deviations are recorded in §8 |
| 1.2 | met | All 21 tables, the 7 pgEnums built from the shared tuples, and indexes match the spec. All 30 FK `ON DELETE` rules in `0001_tables.sql` match the cascade, restrict and set-null table. `users_email_unique` is on `lower(email)` |
| 1.3 | met | Every named check, unique and index in `0002_constraints.sql` matches the spec exactly. `0003_no_staff_overlap.sql` matches the spec SQL, and the comment in `bookings.ts` is there. All 13 required tests exist and pass. The `mapError` fix for the `DrizzleQueryError` cause chain is recorded and has a unit test |
| 1.4 | met | The production guard runs before the pool is built. One transaction does TRUNCATE ... RESTART IDENTITY CASCADE plus all inserts. Ratings are recomputed from non-hidden reviews. The summary prints no hashes and no URL. The count deviations (71 bookings, null logos) are recorded |
| 1.5 | met | Shared enums, labels and base schemas have tests. The api pgEnum test and the web `booking-status.ts` consumer with its test are in place. The root `npm test` runs the shared tests |

## Findings

### [Medium] 500-error logging will write Drizzle query params (password and token hashes) to the logs
- **Where:** apps/api/src/middleware/errorHandler.ts:73 (`log.error({ err, requestId: req.id }, 'Unhandled error')`). Phase 1 changed this file and also brought in Drizzle's error wrapping.
- **Problem:** Drizzle 0.45 throws `DrizzleQueryError`. Its `message` includes `params: ...`, and it also has an enumerable `params` property (see node_modules/drizzle-orm/errors.js:10-19). Any DB error that does not map to 409 (for example `23502` not-null, `22001` value too long, or a connection error during an insert) is logged with all bound values. That includes `password_hash` and `token_hash` once Phase 2 inserts into `users` and `refresh_tokens`. The pino redact list (`*.password`, `*.token`) does not cover `err.params` or the message text. This breaks the rule "never log secrets". Nothing triggers it yet because Phase 1 has no routes, but Phase 2 will.
- **Evidence:** `super(\`Failed query: ${query}\nparams: ${params}\`); this.params = params;`
- **Fix:** In `errorHandler` (or a pino `err` serializer), log only the cause's `code`, `constraint` and `message` plus `err.query`, and drop `params` and the `params:` line. Add a unit test that a wrapped error's params never reach the logged object. Do this before Phase 2 adds auth routes.

### [Low] Seeded barber replies can be timestamped after `now`
- **Where:** apps/api/src/db/seed/run.ts:318 (`r.barberRepliedAt = new Date(r.createdAt.getTime() + 2 * HOUR)`)
- **Problem:** `createdAt` is capped at `now`, but the reply time is then set to `createdAt + 2 h`. For a booking that ended within the last 5 hours, the reply would be dated in the future. This is cosmetic in the demo data and harmless to constraints.
- **Fix:** Use `Math.min(createdAt + 2h, now)`.

## Good practices worth keeping
- Constraint names are exact and the DB tests use real Postgres. That is how the tests caught the `DrizzleQueryError` to 500 mapping bug in `mapError`.
- The seed guard runs before the dynamic `import('./client')`, so a refused production run never opens a connection. The seed also writes everything in one transaction, so it can never leave the database half-written.
- Checks and indexes live in the Drizzle schema, with only the EXCLUDE constraint in custom SQL. That keeps the CI drift check (`db:generate` followed by `git diff --exit-code`) meaningful.

## Disputed findings

None.

## Re-review

Not needed: no Critical or High findings, so no fixes were made in this review step. The Medium finding is carried to MEMORY.md *Known issues* and must be fixed before Phase 2 adds auth routes.
