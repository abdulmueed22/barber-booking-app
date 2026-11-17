# Phase NN — <Phase name> — Specification

| Field | Value |
|---|---|
| Phase | NN — <name> (BUILDPLAN) |
| Status | Draft  <!-- Draft → Approved → Implemented → Reviewed --> |
| Milestone | <M1–M5 if this phase completes one, else —> |
| Author | Claude (phase-spec skill) |
| Created | YYYY-MM-DD |
| Approved | — |
| Base commit | — <!-- filled by /build-phase before the first change --> |

## 1. Goal

Two or three sentences: what works for which user when this phase is done.

## 2. Scope

| Task | Title | Pri | Needs | In scope? |
|---|---|---|---|---|
| N.1 | … | P0 | … | ✅ / ⏭ deferred to Phase X (reason) |

**Out of scope for this phase:** …

## 3. Prerequisites

- Earlier tasks that must be ✅ (check MEMORY.md): …
- Accounts, API keys or local tools the human must provide: …
- New environment variables (also add to `.env.example`): `NAME` (purpose, example value)

## 4. Task specifications

Repeat this block for every in-scope task.

### Task N.x — <title>

**Requirements:** BUILDPLAN N.x · FR-XXX-NN · ARCHITECTURE §n

**What to build:** short description.

**Files to create or change:**
- `apps/api/src/modules/<module>/routes.ts` …

**Database:** tables, columns, constraints, indexes, migrations (or "none").

**API contract:** (one row per route)

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `POST /api/v1/...` | barber (own shop) | `{ field: type, ... }` | 201 `{...}` | 400 VALIDATION, 401, 403 NOT_OWNER, 409 … |

**Business rules:** numbered list, including ownership checks and status transitions.

**UI:** (only if the task has UI)
- Route and component names, server or client component
- Layout from the ui-ux-pro-max guidance, using `CLAUDE.md` §5 tokens only
- Loading, empty and error states. Behaviour at 360 px. Keyboard and focus behaviour

**Edge cases:** …

**Tests:**
- Unit: `<describe/it names>`
- API (Supertest): happy path, validation error, 401, 403 for each denied role, conflict cases
- UI or E2E if needed

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: …
- [ ] …
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

## 5. Implementation order

Ordered list of tasks with the reason for the order.

## 6. Risks and open questions

| # | Question or risk | Proposed answer | Needs human? |
|---|---|---|---|

## 7. Phase verification checklist

- [ ] Every in-scope task meets its acceptance criteria
- [ ] BUILDPLAN *Definition of done* holds for every task
- [ ] MEMORY.md tracker, pipeline and session log updated
- [ ] No secrets committed. New env vars are in `.env.example`

## 8. Implementation notes

<!-- Filled by /build-phase: deviations from this spec, with reasons. -->
