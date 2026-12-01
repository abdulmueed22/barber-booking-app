# CLAUDE.md — Barber Booking Web App

A web platform where barbers list their shops and customers book time slots.
Roles: Guest, Customer, Barber (shop owner), Admin. Includes an admin panel and a RAG chatbot.
Stack: Next.js (App Router) + Express + PostgreSQL/pgvector, TypeScript everywhere, free services only.

---

## 1. Source documents (read before any work)

| File | What it is | Authority |
|---|---|---|
| `docs/ARCHITECTURE.md` | **How** the app is built: stack, structure, conventions, algorithms | 1 — highest |
| `docs/BUILDPLAN.md` | **What** to build and in what order (Phases 0–12, task IDs, *Needs*, *Done when*) | 2 |
| `docs/MEMORY.md` | **What is done**: task tracker, phase pipeline, decisions, session log | Status record |
| `docs/Barber Booking Web App.docx` | SRS: functional requirements (FR-*), pages, data model, NFRs | 3 — requirements |
| `docs/specs/phase-NN-*.md` | Per-phase spec written before coding (see §2) | Binding for its phase |
| `docs/reviews/phase-NN-review.md` | Review report written after coding | Record |

**Conflict rule:** ARCHITECTURE.md > BUILDPLAN.md > SRS. Known SRS conflicts already resolved in ARCHITECTURE:
embeddings are **768-dim Gemini** (not 1536), ORM is **Drizzle** (not Prisma), chunking is **~1000 chars / 150 overlap**.
If a decision must change, update ARCHITECTURE.md first and log it in MEMORY.md → *Decisions log*.

**Paths:** the docs live in `docs/`, not the repo root as ARCHITECTURE §4 shows. Code goes in `apps/web`, `apps/api`,
`packages/shared` at the repo root. The empty `backend/` and `frontend/` folders are leftovers; remove them in task 0.1.

---

## 2. How this project is built: phase by phase, three steps per phase

The app is built **one phase at a time, in BUILDPLAN order (Phase 0 → 12)**. Every phase goes through the same
three-step pipeline. Each step has its own slash command, and each step has a gate that must pass before the next.

```text
 /spec-phase N  ──►  human approves spec  ──►  /build-phase N  ──►  /review-phase N  ──►  next phase
   (spec doc)          (Status: Approved)       (code + tests)      (separate agent)
```

| Step | Command | Skill it runs | Output | Gate to move on |
|---|---|---|---|---|
| 1. Spec | `/spec-phase <N>` | `phase-spec` | `docs/specs/phase-NN-<slug>.md` with Status `Draft` | Human reads it and sets Status to `Approved` (or tells Claude "spec approved") |
| 2. Build | `/build-phase <N>` | `phase-build` | Code, tests, one commit per task, MEMORY.md ticks, spec Status `Implemented` | Every task's *Done when* + `npm run lint`, `npm run typecheck`, `npm test` pass |
| 3. Review | `/review-phase <N>` | `phase-review` | `docs/reviews/phase-NN-review.md`, fixes for blocking findings, spec Status `Reviewed` | Verdict is `PASS` or `PASS WITH NOTES` |

Rules for the pipeline:
- **No code without an approved spec.** `/build-phase` refuses to start if the spec is not `Approved`
- **The spec is binding.** If implementation must deviate, record it under the spec's *Implementation notes* and,
  when it changes architecture, in ARCHITECTURE.md + MEMORY.md *Decisions log*
- **Review is done by a separate agent** (`.claude/agents/phase-reviewer.md`) with a fresh context and read-only
  tools. The agent that wrote the code never approves its own work
- **A phase starts only when the previous phase is `Reviewed`.** Cross-phase dependencies (e.g. 2.6 needs 8.1) are
  marked ⏭ deferred in the spec and picked up in the phase that unblocks them
- **Stop at every gate** and summarise for the human. Never chain spec → build → review in one turn
- Within a phase, tasks are built in BUILDPLAN order, one commit per task: `feat(<area>): <task id> <short title>`.
  Review fixes are committed as `fix(<area>): phase <N> review fixes`
- This phase workflow replaces BUILDPLAN's "one task per session" loop. Everything else in BUILDPLAN still applies

**Phase slugs** (used in spec and review filenames):
`00-setup` · `01-database` · `02-auth` · `03-barber-shop` · `04-public-browsing` · `05-booking` ·
`06-barber-bookings` · `07-reviews` · `08-notifications` · `09-admin` · `10-rag-chatbot` · `11-polish` · `12-deployment`

**Milestones:** M1 end of Phase 3 · M2 end of Phase 6 · M3 end of Phase 9 · M4 end of Phase 10 · M5 end of Phase 12.

---

## 3. Every session

1. Read `docs/MEMORY.md`. Its *Phase pipeline* table tells you which phase and which step is next
2. Read the matching BUILDPLAN phase, ARCHITECTURE sections, and the phase spec if it exists
3. Do only the step that was asked for, then update MEMORY.md (tracker, pipeline, session log at the **top**)
4. Stop and summarise, including anything the human must do (accounts, API keys, approvals)

---

## 4. Non-negotiables (summary; details in ARCHITECTURE.md)

- **Free resources only** (ARCHITECTURE §2). Ask before adding any paid or credit-card-only service or dependency
- **Do not introduce:** Prisma, Redis, MongoDB, Firebase, NextAuth/Auth.js, a separate vector DB,
  Next.js API routes for business logic, or a paid UI kit
- Backend layers one way only: `routes → controller → service → repository → db`
- Every API route: Zod validation, role check, **ownership check in the service**, Supertest tests including a **403 case**
- Error shape always `{ "error": { "code", "message", "details"? } }`. Postgres `23P01` maps to 409 `SLOT_TAKEN`
- The browser talks only to the Next.js origin. `/api/*` is rewritten to Express so cookies stay first-party
- Times are stored in UTC and shown in the shop time zone (`Asia/Karachi` default). Money is `numeric(10,2)` PKR
- Never return password or token hashes, never log secrets, never commit `.env`. Add new vars to `.env.example`
- Definition of done per task: BUILDPLAN *Definition of done* (loading/empty/error states, works at 360 px, tests pass)

**Commands** (available after Phase 0): `npm run dev` · `npm run lint` · `npm run typecheck` · `npm test` ·
`npm run db:migrate` · `npm run db:seed` · `docker compose up -d`

---

## 5. Design system (generated with the UI UX Pro Max skill)

Use the **`ui-ux-pro-max`** skill for every UI task (pages, components, layout, accessibility review). Its layout and
UX suggestions apply, but the **palette and fonts below are fixed** for this project. Do not invent new colors.

**Direction:** classic barbershop. Deep charcoal with a brass-gold accent and warm stone neutrals.
Style is **Soft UI Evolution**: soft shadows, subtle depth, clear contrast, rounded corners, 150–300 ms transitions.
Source: the UI UX Pro Max *Luxury/Premium* palette ("premium black + gold") with neutrals warmed to stone,
plus its *Booking & Appointment* rule of a green "available" signal for slots.

### Colors — light (default)

| Token (shadcn CSS var) | Hex | Use |
|---|---|---|
| `--background` | `#FAFAF9` | Page background |
| `--foreground` | `#0C0A09` | Body text |
| `--card` / `--popover` | `#FFFFFF` | Cards, sheets, dropdowns |
| `--card-foreground` | `#0C0A09` | Text on cards |
| `--primary` | `#1C1917` | Primary buttons, navbar, sidebar |
| `--primary-foreground` | `#FFFFFF` | Text on primary |
| `--secondary` | `#44403C` | Secondary buttons, chips |
| `--secondary-foreground` | `#FFFFFF` | Text on secondary |
| `--brand` *(custom)* | `#A16207` | Brass gold: **Book now** CTA, links, active nav, rating stars, highlights |
| `--brand-foreground` *(custom)* | `#FFFFFF` | Text on brand |
| `--muted` / `--accent` | `#F5F5F4` | Muted surfaces, hover rows (shadcn `accent` is a hover surface, not the brand) |
| `--muted-foreground` | `#57534E` | Secondary text, captions |
| `--border` / `--input` | `#D6D3D1` | Borders, inputs |
| `--ring` | `#A16207` | Focus ring |
| `--destructive` | `#DC2626` | Delete, errors |

### Colors — dark (`.dark`)

| Token | Hex |
|---|---|
| `--background` | `#0C0A09` |
| `--foreground` | `#FAFAF9` |
| `--card` / `--popover` | `#1C1917` |
| `--primary` / `--primary-foreground` | `#E7E5E4` / `#0C0A09` |
| `--secondary` / `--secondary-foreground` | `#292524` / `#FAFAF9` |
| `--brand` / `--brand-foreground` | `#CA8A04` / `#0C0A09` |
| `--muted` / `--accent` | `#292524` |
| `--muted-foreground` | `#A8A29E` |
| `--border` / `--input` | `#44403C` |
| `--ring` | `#CA8A04` |
| `--destructive` | `#B91C1C` |

### Semantic and booking-status colors (both modes, white text)

| Meaning | Hex | Where |
|---|---|---|
| Success / slot available / `completed` | `#15803D` | Free slots, success toasts, completed badge |
| Warning / `pending` | `#B45309` | Pending badge, approval-pending banner |
| Info / `confirmed` | `#1D4ED8` | Confirmed badge, calendar blocks |
| `cancelled` | `#78716C` | Cancelled badge (muted) |
| Error / `no_show` / rejected | `#DC2626` | No-show badge, rejected banner |

Status colours used **as text** on the page background (not on a solid badge) use `text-success-text`,
`text-warning-text`, `text-info-text`: the base hue in light mode, and a lighter step of the same hue in dark mode
(`#4ADE80`, `#FBBF24`, `#60A5FA`), because the base colours are only ~3.9:1 on `#0C0A09` (added in Phase 11). Red text and outline
destructive buttons use `text-destructive-text` (`#DC2626` light, `#F87171` dark); `bg-destructive` stays for fills.

Every text pair above was checked for at least 4.5:1 contrast (WCAG AA) in both modes.
Never use color alone for status. Always pair it with a label or icon.

### Typography
- **Headings:** Playfair Display (600/700), a classic premium feel for titles and shop names
- **Body and UI:** Inter (400/500/600) for forms, tables and dashboards
- Load both with `next/font/google`. Body text is at least 16 px on mobile, line height 1.5–1.6
- Prices and times use Inter with `tabular-nums`

### UI rules
- Icons: **lucide-react** only (shadcn default). No emojis as icons
- Radius: `--radius: 0.625rem` (cards `rounded-xl`, buttons and inputs `rounded-lg`)
- Shadows stay soft and low: `shadow-sm` on cards, `shadow-md` on hover and popovers. No heavy 3D or glass effects
- Every clickable element has `cursor-pointer`, a hover state, and a visible `focus-visible` ring (`--ring`)
- Respect `prefers-reduced-motion`. Transitions are 150–300 ms
- Mobile-first. Check 360, 768, 1024 and 1440 px. Touch targets are at least 44 px
- Colors come only from tokens (`bg-primary`, `text-brand`…). **No raw hex in components**
- Shop photos go through Cloudinary transforms and `next/image`, always with `alt` text
