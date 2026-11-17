---
description: Step 3 of 3. Code-review an implemented phase with the separate phase-reviewer agent, save the report, and fix blocking findings. Usage /review-phase <phase-number>
argument-hint: <phase number 0-12, default = phase awaiting review>
---

Review Phase $ARGUMENTS of the Barber Booking app.

Use the `phase-review` skill and follow its procedure exactly. In short:
1. Check that the spec has `Status: Implemented` and a base commit
2. Launch the `phase-reviewer` agent (separate context, read-only) on the phase diff. Do not review the code yourself
3. Save its report to `docs/reviews/phase-NN-review.md`
4. Fix every Critical and High finding with tests, commit `fix(<area>): phase <N> review fixes`, and run the reviewer once more to verify
5. On `PASS` or `PASS WITH NOTES`, set the spec to `Status: Reviewed`, update `docs/MEMORY.md`, and stop with a summary and the next `/spec-phase` to run

If no phase number was given, use the phase whose Build column is done but Review column is not in `docs/MEMORY.md`.
