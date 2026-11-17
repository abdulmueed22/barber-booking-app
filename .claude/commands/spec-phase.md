---
description: Step 1 of 3. Write the spec document for a BUILDPLAN phase (no code). Usage /spec-phase <phase-number>
argument-hint: <phase number 0-12, default = next phase>
---

Write the specification for Phase $ARGUMENTS of the Barber Booking app.

Use the `phase-spec` skill and follow its procedure exactly. In short:
1. Check that the previous phase is `Reviewed` in `docs/MEMORY.md`
2. Read the phase in `docs/BUILDPLAN.md`, the cited sections of `docs/ARCHITECTURE.md`, the SRS, and existing code
3. Write `docs/specs/phase-NN-<slug>.md` from the skill's template, with `Status: Draft`
4. Update `docs/MEMORY.md`, then stop and ask the human to review and approve the spec

Do not write any application code in this step.
If no phase number was given, use the next phase from the *Phase pipeline* table in `docs/MEMORY.md`.
