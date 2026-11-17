---
description: Step 2 of 3. Implement an approved phase spec in code, task by task, with tests and one commit per task. Usage /build-phase <phase-number>
argument-hint: <phase number 0-12, default = next phase>
---

Implement Phase $ARGUMENTS of the Barber Booking app from its approved spec.

Use the `phase-build` skill and follow its procedure exactly. In short:
1. Refuse to start unless `docs/specs/phase-NN-*.md` has `Status: Approved`
2. Record the base commit in the spec header
3. Build every in-scope task in the spec's order: code, tests, lint, typecheck, test, commit `feat(<area>): <task id> <title>`, tick in `docs/MEMORY.md`
4. Record any deviation in the spec's *Implementation notes*
5. Set the spec to `Status: Implemented`, update `docs/MEMORY.md`, stop, and tell the human to run `/review-phase`

Follow `CLAUDE.md` and `docs/ARCHITECTURE.md` for every decision. Use the `ui-ux-pro-max` skill and the `CLAUDE.md` design system for all UI.
If no phase number was given, use the next phase from the *Phase pipeline* table in `docs/MEMORY.md`.
