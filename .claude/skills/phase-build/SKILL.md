---
name: phase-build
description: Implement an approved phase spec of the Barber Booking app in code, task by task, with tests and one commit per task. Use when the user runs /build-phase, or asks to "implement phase N", "build the spec" or "code phase N". Refuses to start unless docs/specs/phase-NN-*.md has Status Approved. Ends with the spec at Status Implemented and hands off to /review-phase.
---

# Phase build

Step 2 of the phase pipeline in `CLAUDE.md` §2. The approved spec is the contract.

## Procedure

1. **Check the gate.**
   - Find `docs/specs/phase-NN-*.md` for the requested phase (default: next phase in MEMORY.md *Phase pipeline*)
   - Its header must say `Status: Approved`. If it says `Draft`, stop and ask the human to approve it first.
     If no spec exists, stop and tell them to run `/spec-phase N`
2. **Prepare.**
   - Read the spec fully, then `CLAUDE.md`, the ARCHITECTURE sections it cites, and MEMORY.md
   - If the folder is not a git repository yet (Phase 0), run `git init` and make an initial commit of the docs
     and `.claude` folder before any app code
   - Record `git rev-parse HEAD` as *Base commit* in the spec header. The reviewer diffs from it
3. **Build each in-scope task in the spec's implementation order.** For every task:
   1. Mark it 🟡 in MEMORY.md
   2. Implement exactly what the spec says, following ARCHITECTURE.md conventions
      (layers, Zod, error shape, ownership checks in services, explicit select columns)
   3. For UI work, use the `ui-ux-pro-max` skill and the `CLAUDE.md` §5 tokens. No raw hex values, lucide icons only,
      loading, empty and error states, works at 360 px
   4. Write the tests listed in the spec, including 403 cases for denied roles
   5. Run `npm run lint`, `npm run typecheck` and `npm test`, and check the task's acceptance criteria.
      Fix failures before moving on. Never skip, weaken or delete a test to make it pass
   6. Commit: `feat(<area>): <task id> <short title>`, ending with the attribution line from the system prompt
   7. Mark the task ✅ in MEMORY.md
4. **Handle deviations.** If the spec is wrong or impossible, choose the option closest to ARCHITECTURE.md, record it
   in the spec's *Implementation notes* with the reason, and log architecture changes in ARCHITECTURE.md and the
   MEMORY.md *Decisions log*. If the choice is the human's to make (a paid service, a scope change), stop and ask.
5. **Respect the rules.** Free services only. None of the banned dependencies in `CLAUDE.md` §4.
   Never commit `.env` or secrets. Add new variables to `.env.example`.
6. **Finish.**
   - Run the full check suite once more on the whole repo
   - Set the spec to `Status: Implemented`
   - Update MEMORY.md: *Current status*, the Build column in *Phase pipeline*, known issues, and a session log entry
     at the top. Commit the doc updates
   - Stop and summarise: tasks done, tests added, deviations, anything the human must do.
     Tell them to run `/review-phase N`. Do not review your own work
