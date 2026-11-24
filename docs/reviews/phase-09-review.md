# Phase 09 — Admin panel — Review

| Field | Value |
|---|---|
| Phase | 09 — Admin panel (M3) |
| Date | 2026-11-24 |
| Reviewer | `phase-reviewer` agent (separate context, read-only), quick review at the human's request |
| Base commit | `3caa238` |
| Head commit | `79a285a` |
| Final verdict | **PASS WITH NOTES** |

---

## Verdict: PASS WITH NOTES

## Checks
| Check | Result |
|---|---|
| npm run lint | pass (eslint clean, prettier clean) |
| npm run typecheck | pass (api, web, shared) |
| npm test | not run in full, as requested (it takes 30+ min on the remote DB). Targeted runs: web `src/components/admin` passed 11 files / 38 tests. API `src/modules/admin`, first run: 1 failed, 159 passed, 39 skipped. The failures were `Connection terminated due to connection timeout` errors from the remote DB in `beforeAll`, plus one knock-on failure in `admin-logs.db.test.ts`. Rerun by part: logs + moderation passed 12/12; the other 9 files passed 187/187. **So all API admin tests pass.** |

## Task conformance
| Task | Status | Notes |
|---|---|---|
| 9.1 | met | One router applies `authenticate, authorize('admin'), noStore` (`apps/api/src/modules/admin/routes.ts:26`). `logAdminAction` takes a `DbTx`. The roles test covers all 22 routes for 401, customer 403, barber 403 and no-store. The audit coverage test checks that its cases cover all of `ADMIN_ACTIONS`. |
| 9.2 | met | Guarded transitions come from the single `SHOP_RULES` table. The log is written in the same transaction. `emitShopSafely` runs after commit. 409 `SHOP_NOT_SUBMITTED` / `INVALID_SHOP_STATUS {current}` work, and the parallel-approve test passes. The suspend/reactivate events, templates and notification types are added. |
| 9.3 | met | Self-change gives 409. In one transaction: guarded update, then `revokeAllForUser`, then the log (`details: {role, reason}`). The deactivated-login 403 test exists and passes. Columns are selected explicitly, with no password hash. |
| 9.4 | met | Hide/unhide does `lockShop`, then a guarded update, then `recalcShopRating`, then the log, all in one transaction. The queue uses `moderated_at`. Reporter identities are not returned. |
| 9.5 | met (one small deviation, below) | Karachi boundaries are computed in SQL. Series buckets come from `generate_series`. The chart has a table fallback and respects reduced motion. The single plotted series is recorded in implementation note 2. |
| 9.6 | met | Read-only. Inclusive dates in Karachi days. One extra query for services (no N+1). The 366-day span is validated. |
| 9.7 | partly met | Catalog CRUD, the `cities` table, and city rename in the same transaction (with `shopsUpdated`) all work. Business rule 2 (a retired category must not be silently dropped when a barber edits) is not met; see the Medium finding. |
| 9.8 | met | Filters by admin, action, target and date. `targetHref` is set. Read-only. |

## Findings
### [Medium] A barber cannot save a service whose category an admin retired
- **Where:** `apps/web/src/components/barber/service-dialog.tsx:173-179` and `apps/api/src/modules/services/service.ts:69`
- **Problem:** Spec 9.7 rule 2 says the barber dialog shows a current inactive category as "(retired)" "so editing does not silently drop it". The dialog now shows it and pre-selects it. But every save sends `categoryId` (line 106). The update path then runs `checkCategory`, which calls `isActiveCategory` and rejects inactive categories. So once a category is retired, editing any field of such a service (price, duration, name) returns 400 "Choose a category from the list". The barber has to change the category to save, which is exactly the forced drop the rule was meant to prevent. No test covers this: `services.db.test.ts` only has "create rejects inactive category".
- **Evidence:** `async function update(...) { ... await checkCategory(db, body.categoryId); await repo.updateService(db, id, body); }`
- **Fix:** On update, accept an inactive `categoryId` when it equals the service's current `category_id`. Only reject a change *to* an inactive category. Add a DB test: "update keeps a retired category".

### [Low] The stats endpoint makes 5 SQL round trips; spec 9.5 rule 6 allows at most 4
- **Where:** `apps/api/src/modules/admin/stats/service.ts:27-33`
- **Problem:** `userCounts`, `shopCounts`, `bookingCounts`, `bookingSeries` and `topShops` run as 5 parallel queries. The deviation is not recorded in the spec's *Implementation notes*, and the doc comment still says "Four queries in parallel". The performance impact is negligible.
- **Fix:** Fold `shopCounts` into the `userCounts` query (two scalar subqueries), or record the deviation in the Implementation notes.

### [Low] The first API test run hit DB connection timeouts
- **Where:** `admin-moderation.db.test.ts:57` (in `beforeAll`) and `admin-logs.db.test.ts:87`
- **Problem:** These came from the environment (`Connection terminated due to connection timeout` against the remote dev DB), and both suites pass when run again. Even so, a whole file failing in `beforeAll` makes the suite fragile in CI.
- **Fix:** Optional. Raise the pool `connectionTimeoutMillis` for test runs, or limit DB-suite parallelism.

Notes, not findings:
- **Live Chrome check (§7):** the build did not run it (implementation note 13), and I did not run it either. It is still open for the human to do.
- **Design system:** I scanned `components/admin`, `app/admin` and `lib/admin-format.ts` and found no raw hex or off-palette Tailwind colours. The only hex is inside shadcn's generated `ui/chart.tsx` selectors, which match Recharts' default stroke colours rather than setting any colour. Status badges always show icon plus text label. Icons are lucide, and `next/image` has `alt` text.

## Good practices worth keeping
- Every status change is a guarded `UPDATE … WHERE <from-state>`, followed by a re-read for a precise 404 or 409 `{current}`. Shop events fire only after commit, through `emitShopSafely`.
- The audit coverage test checks its case list against `ADMIN_ACTIONS`, so a new admin action without a log test fails CI.
- One middleware chain on the admin router, plus a table-driven roles test over every route, makes it hard to forget authorization on a new route.

---

## Disputed findings

None.

## Re-review

Not needed: no Critical or High findings, so nothing was fixed in this step. The Medium and Low findings are recorded
in `docs/MEMORY.md` → *Known issues*.
