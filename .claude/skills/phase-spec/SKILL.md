---
name: phase-spec
description: Write the specification document for one BUILDPLAN phase of the Barber Booking app before any code is written. Use when the user runs /spec-phase, asks to "spec phase N", "plan the next phase", or "write the spec for Phase N". Produces docs/specs/phase-NN-<slug>.md with Status Draft and stops for human approval. Never writes application code.
---

# Phase spec

Step 1 of the phase pipeline in `CLAUDE.md` §2. Output is a spec document, never code.

## Inputs

- Argument: phase number `0`–`12`. If none is given, use the phase shown as next in `docs/MEMORY.md` → *Phase pipeline*
- Spec file: `docs/specs/phase-NN-<slug>.md` (two-digit number, slug from `CLAUDE.md` §2)

## Procedure

1. **Check the gate.** Read `docs/MEMORY.md`. The previous phase must be `Reviewed` in the *Phase pipeline* table
   (Phase 0 has no previous phase). If not, stop and tell the user which step is missing.
   If the spec already exists and is `Approved` or later, stop and ask before overwriting it.
2. **Read the sources.**
   - `docs/BUILDPLAN.md`: the phase's task table (IDs, priority, *Needs*, *Done when*) and *Definition of done*
   - `docs/ARCHITECTURE.md`: every section the tasks touch
   - The SRS (`docs/Barber Booking Web App.docx`): matching FR-* requirements, pages, data model and NFRs.
     Read it with `python -I` and `zipfile` on `word/document.xml`, and call `sys.stdout.reconfigure(encoding='utf-8')`
   - Specs and review reports of earlier phases, plus the code that exists now, so the spec matches reality
3. **Sort the tasks.** List every task in the phase. Mark a task ⏭ *deferred* when its *Needs* point to a later
   phase, and name the phase that will pick it up. Include P2/P3 tasks unless the user said to defer them.
4. **Design the UI parts.** For any task with pages or components, use the `ui-ux-pro-max` skill for layout, UX and
   accessibility guidance on those pages. Use only the palette, fonts and rules in `CLAUDE.md` §5.
5. **Write the spec** from `template.md` in this folder. Be concrete: exact routes, Zod fields, status codes,
   error codes, table columns, component names, file paths and test case names. Trace every requirement to a
   task ID and an FR-* ID where one exists. Put anything you could not decide under *Open questions*.
6. **Update MEMORY.md.** Set the phase's Spec column to `Draft` in *Phase pipeline* and add a session log entry
   at the top.
7. **Stop.** Summarise the spec in a few lines: tasks in scope, deferred tasks, open questions, and any accounts or
   keys the human must create. Ask the human to review it and approve it by setting `Status: Approved` or by
   saying "spec approved". Do not start building.

## When the human approves in chat

If the human says the spec is approved, set `Status: Approved` and the approval date in the spec header, set the
Spec column in MEMORY.md to `Approved`, and tell them to run `/build-phase N`.

## Quality bar

- A developer who has never seen the project can implement the phase from the spec plus ARCHITECTURE.md
- Every task has testable acceptance criteria that include BUILDPLAN's *Done when*
- Every API route lists who can call it and which roles get 403
- No placeholder text such as "TBD" outside *Open questions*
