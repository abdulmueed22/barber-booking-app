# Phase 00 — Project setup — Review

| Field | Value |
|---|---|
| Phase | 00 — Project setup |
| Date | 2026-11-17 |
| Base commit | 912a73ebc5f7902a4de5773adc31758dbff69cb3 |
| Head commit | 3fc999f9edef961bae6c8bcfd5ab131b75cf3743 |
| Reviewer | `phase-reviewer` agent (quick review, as requested by the human) |

---

## Reviewer report

## Verdict: PASS WITH NOTES

## Checks
| Check | Result |
|---|---|
| npm run lint | pass (ESLint clean, Prettier all files formatted) |
| npm run typecheck | pass (all workspaces) |
| npm test | pass (api suites pass; web 2 files, 11 tests passed; DB-backed health test skipped locally since `RUN_DB_TESTS` unset) |

## Task conformance
| Task | Status | Notes |
|---|---|---|
| 0.1 | met | Workspaces, root scripts, `@barber/shared` linked into both apps, lockfile committed |
| 0.2 | met | Strict tsconfig base, flat ESLint config, Prettier, `.gitattributes`, `.env.example`, `LOG_LEVEL` added to ARCHITECTURE §13. Deviations (TS 5.9, `*.md` excluded from Prettier, `react-jsx`) recorded in spec §8 |
| 0.3 | partly met | `docker-compose.yml` present but never run locally (no Docker; human chose Neon). Only exercised indirectly via the same image as CI's service container. Recorded in notes |
| 0.4 | met | Express app factory, requestId, helmet, cors, JSON limit, health route with injected DB ping, error handler mapping 23P01→409 SLOT_TAKEN and 23505→409 CONFLICT with the `{ error: { code, message, details? } }` shape |
| 0.5 | met (needs visual check) | `/api` rewrite, health status component with loading/error states, no raw hex or off-palette colors in components. 360 px layout not verified in a real browser |
| 0.6 | partly met | Vitest + Supertest in place; `.github/workflows/ci.yml` runs lint/typecheck/test/build against a pgvector service. *Done when* is "CI green on push", and nothing in the repo shows a green run yet |

## Findings
### Medium "CI green on push" not shown yet
- **Where:** /f/barber-booking-app/.github/workflows/ci.yml
- **Problem:** BUILDPLAN 0.6's *Done when* is "CI green on push". The remote `origin` is configured but a green run could not be confirmed. That run is also the only place the `db: ok` path (`health.db.test.ts`, gated by `RUN_DB_TESTS=1`) and the compose image get exercised.
- **Fix:** Human pushes `main` and confirms the Actions run is green before Phase 1 starts. Record the run link in MEMORY.md.

### Low DB-backed test is skipped by default
- **Where:** /f/barber-booking-app/apps/api/src/modules/health/health.db.test.ts
- **Problem:** `npm test` locally passes without ever touching Postgres. Deviation is recorded and acceptable now, but Phase 1 (migrations) and Phase 5 (booking concurrency test) must run against a real DB.
- **Fix:** In Phase 1 set `RUN_DB_TESTS=1` in the local `.env` (Neon or Docker on 5433). Do not add the gate to concurrency or other must-run tests.

### Low 360 px layout not visually checked
- **Where:** /f/barber-booking-app/apps/web/src/app/page.tsx
- **Problem:** Implementation notes admit the page was not checked in a browser at 360 px, which is part of the Definition of done.
- **Fix:** Quick check in browser devtools at 360 px.

## Good practices worth keeping
- `createApp(deps)` injects the DB ping, so tests swap dependencies without mocks. The health service logs only the error message, never the connection string.
- `mapError` covers the Postgres, Zod and body-parser errors in one place, all returning the contract error shape.
- CI uses read-only `permissions`, cancels superseded runs, and takes Node from `.nvmrc`.

---

## Additional findings (main session, not from the reviewer)

The human's first GitHub Actions run on commit 3fc999f **failed** (red after 32 s). The reviewer could not see it,
so it graded the Medium finding above as "unconfirmed". The main session reproduced CI in a fresh clone and found
two blocking bugs. They are added here as High and fixed under the review-fix rules.

### High `npm ci` fails: jsdom override conflicts with a direct dependency
- **Where:** /f/barber-booking-app/package.json (`overrides.jsdom`)
- **Problem:** The root has both `overrides: { jsdom: "26.1.0" }` and `devDependencies.jsdom: "^26.1.0"`. npm 11
  rejects that pair (`Override for jsdom@^26.1.0 conflicts with direct dependency`) and `npm ci` aborts with a
  misleading "can only install with an existing package-lock.json" error. CI stops at its first step.
- **Fix:** Remove the `overrides` block. The root dev dependency already pins jsdom 26.1 and hoists it for Vitest.

### High web typecheck fails on a clean checkout
- **Where:** /f/barber-booking-app/apps/web/src/app/layout.tsx
- **Problem:** `RootLayout` uses the global `LayoutProps` type, which Next.js generates only during `next dev` or
  `next build`. CI runs typecheck before build, so a clean checkout fails with
  `TS2304: Cannot find name 'LayoutProps'`. Local runs passed only because `.next/` existed.
- **Fix:** Type the props explicitly: `Readonly<{ children: ReactNode }>`.

---

## Disputed findings

None.

## Fixes

- Commit `cd155cd` `fix(ci): phase 0 review fixes`: removed the root `overrides.jsdom` block, and typed `RootLayout`
  props explicitly. The check that would have caught both is CI itself on a clean checkout. It was reproduced
  locally on a fresh clone (`npm ci`, migrate, lint, typecheck, test, build all pass) before pushing.

## Re-review

Diff `3fc999f..cd155cd`, reviewed by the `phase-reviewer` agent.

**Verdict: PASS**

| Check | Result |
|---|---|
| npm ci --dry-run | pass (overrides conflict gone) |
| npm run lint | pass |
| npm run typecheck | pass (all workspaces) |
| npm test | pass (api 19 passed + 1 skipped; web 11 passed) |

- High `npm ci` conflict: **resolved**. The `overrides` block is removed and `npm ci --dry-run` completes
- High `LayoutProps` on a clean checkout: **resolved**. `RootLayout` uses `Readonly<{ children: ReactNode }>`
- New findings: none. The skipped test is the DB-backed health test, gated by `RUN_DB_TESTS` (spec §8); CI runs it

## Final verdict: PASS WITH NOTES

Open notes (carried to MEMORY.md *Known issues*): confirm the GitHub Actions run on `cd155cd` is green (0.3 and 0.6
*Done when*), enable `RUN_DB_TESTS=1` locally in Phase 1, and check the home page at 360 px in a browser.
