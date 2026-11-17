---
name: phase-review
description: Review an implemented phase of the Barber Booking app with a separate read-only reviewer agent, write the review report, and fix blocking findings. Use when the user runs /review-phase, or asks to "review phase N" or "code review the phase". Requires the phase spec at Status Implemented. Produces docs/reviews/phase-NN-review.md and moves the spec to Reviewed when the verdict passes.
---

# Phase review

Step 3 of the phase pipeline in `CLAUDE.md` §2. The review itself is done by the **`phase-reviewer` agent**, which
has a fresh context and read-only tools. The main session never grades its own code.

## Procedure

1. **Check the gate.** The spec `docs/specs/phase-NN-*.md` must say `Status: Implemented` and have a *Base commit*.
   If not, stop and tell the human which step is missing.
2. **Launch the reviewer.** Use the Agent tool with `subagent_type: "phase-reviewer"`. Pass:
   - The phase number and the spec path
   - The base commit, and the instruction to review `git diff <base>..HEAD` plus the files it touches
   - Nothing else. Do not summarise the work or argue for it. The reviewer must judge the code on its own
3. **Write the report.** Save the reviewer's report to `docs/reviews/phase-NN-review.md` unchanged, under a header
   with the phase, date, base commit and head commit.
4. **Fix blocking findings.** For every `Critical` and `High` finding:
   - Fix it, add or adjust a test that would have caught it, and run lint, typecheck and tests
   - If you believe a finding is wrong, do not fix it. Write your reasoning in the report under *Disputed findings*
   - Commit the fixes as `fix(<area>): phase <N> review fixes`
5. **Re-review once if anything was fixed.** Launch `phase-reviewer` again on `git diff <previous head>..HEAD` with
   the list of findings it must verify. Append its verdict to the report under *Re-review*.
   If it still returns `CHANGES REQUIRED`, stop and ask the human how to proceed.
6. **Close the phase** when the final verdict is `PASS` or `PASS WITH NOTES`:
   - Set the spec to `Status: Reviewed`
   - Update MEMORY.md: Review column in *Phase pipeline*, milestone ticks, `Medium`/`Low` findings under
     *Known issues*, and a session log entry at the top. Commit the report and doc updates
7. **Stop and summarise:** the verdict, what was fixed, what is left as notes, and the next phase to spec with
   `/spec-phase <N+1>`.
