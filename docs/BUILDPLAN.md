# BUILDPLAN.md — Barber Booking Web App

> **For Claude Code:** This is the ordered plan. Build **one task at a time, top to bottom**.
> A task may start only when every task in its *Needs* column is ✅ in `MEMORY.md`.
> Follow `ARCHITECTURE.md` for every technical decision. **Use free resources only** (ARCHITECTURE §2):
> Cloudinary for images, Neon/Supabase for Postgres, Vercel + Render for hosting, Gemini/Groq free tier for AI,
> Leaflet + OpenStreetMap for maps, Resend/Brevo/Gmail SMTP for email. Ask before adding anything paid.
>
> **For the human:** this is also your reference for how the app is being built and in what order.

---

## How to work through this plan (every session)

1. Read `MEMORY.md` → find the **next task** (first task not ✅ whose *Needs* are all ✅). A task whose *Needs* point to a later phase (e.g. 2.6 → 8.1) is skipped and done once that dependency is ✅. P2/P3 tasks may be deferred to reach the next milestone faster; mark them ⏭ in `MEMORY.md`
2. Read the matching section of `ARCHITECTURE.md`
3. Build the task, including its tests
4. Check that the task's **Done when** criteria all pass, plus `npm run lint`, `npm run typecheck`, `npm test`
5. Update `MEMORY.md`: tick the task, add a session log entry, note decisions and known issues
6. Commit: `feat(<area>): <task id> <short title>`
7. Stop and summarise for the human. Do not start the next phase without being asked

**Priority key:** **P0** = needed for the app to run at all · **P1** = Must-have (SRS "M") · **P2** = Should-have · **P3** = Could-have / stretch

**Milestones**
- **M1 (end of Phase 3):** you can register, log in, and a barber can create a shop → *the app runs*
- **M2 (end of Phase 6):** customers can find shops and book; barbers manage bookings → *core product works*
- **M3 (end of Phase 9):** reviews, notifications, admin panel → *feature-complete without AI*
- **M4 (end of Phase 10):** RAG chatbot → *full v1.0*
- **M5 (end of Phase 12):** deployed on free hosting with demo data → *portfolio ready*

---

## Phase 0 — Project setup (P0)

| ID | Task | Pri | Needs | Done when |
|---|---|---|---|---|
| 0.1 | Create monorepo with npm workspaces: `apps/web`, `apps/api`, `packages/shared`; root scripts `dev`, `build`, `lint`, `typecheck`, `test` | P0 | — | `npm install` works at root; `npm run dev` starts both apps |
| 0.2 | TypeScript strict config, ESLint, Prettier, `.editorconfig`, `.gitignore`, `.env.example` (ARCHITECTURE §13) | P0 | 0.1 | `npm run lint` and `npm run typecheck` pass |
| 0.3 | `docker-compose.yml` with `pgvector/pgvector:pg16` (port 5432, volume) | P0 | 0.1 | `docker compose up -d` gives a reachable DB |
| 0.4 | Express skeleton: `app.ts`/`server.ts`, Zod env config, helmet, cors, cookie-parser, pino + requestId, `AppError`, central error handler, `GET /api/v1/health` | P0 | 0.2 | `/api/v1/health` returns `{status:'ok', db:'ok'}` |
| 0.5 | Next.js skeleton: App Router, Tailwind, shadcn/ui init, `sonner`, TanStack Query provider, `/api` rewrite to Express, `lib/api.ts` fetch wrapper | P0 | 0.2 | Home page calls `/api/v1/health` through the rewrite and shows "API ok" |
| 0.6 | Vitest in both apps, Supertest in api, GitHub Actions CI (Postgres service → migrate → lint → typecheck → test) | P0 | 0.4 | CI green on push |

## Phase 1 — Database (P0)

| ID | Task | Pri | Needs | Done when |
|---|---|---|---|---|
| 1.1 | Drizzle setup, first migration creating extensions `pgcrypto`, `btree_gist`, `pg_trgm`, `vector` | P0 | 0.3, 0.4 | `npm run db:migrate` runs cleanly |
| 1.2 | Schema for all tables (ARCHITECTURE §7) with enums, FKs, indexes | P0 | 1.1 | Migration creates all tables |
| 1.3 | Custom SQL migration: `no_staff_overlap` exclusion constraint, review unique + rating check, booking range check, HNSW index | P0 | 1.2 | Test inserting two overlapping bookings fails with `23P01` |
| 1.4 | Seed script: 1 admin, 6 approved shops (2 cities, with hours, services, staff, Cloudinary demo images or placeholders), 1 pending shop, 10 customers, past/future bookings, reviews | P0 | 1.3 | `npm run db:seed` fills the DB; re-running resets it |
| 1.5 | `packages/shared`: enums (roles, booking status, shop status) and base Zod schemas | P0 | 1.2 | Imported by both apps |

## Phase 2 — Authentication and RBAC (P0)

| ID | Task | Pri | Needs | Done when |
|---|---|---|---|---|
| 2.1 | `POST /auth/register` (customer or barber), `/login`, `/logout`, `/refresh`, `GET /auth/me`; bcrypt; JWT access + rotating hashed refresh tokens in httpOnly cookies | P0 | 1.5 | API tests for each route, including wrong password and reused refresh token |
| 2.2 | Middleware `authenticate`, `optionalAuth`, `authorize(...roles)`; login rate limit (10/min/IP) | P0 | 2.1 | Tests: 401 without cookie, 403 wrong role |
| 2.3 | Pages `/login`, `/register` (role choice), auth context/hook, navbar shows user menu by role, logout | P0 | 2.1, 0.5 | Can register and log in from the browser; cookie set via same origin |
| 2.4 | Next.js `middleware.ts` route protection for `/account`, `/book`, `/barber`, `/admin`; `/403` page; auto refresh on 401 in fetch wrapper | P0 | 2.3 | Customer visiting `/admin` → `/403`; logged-out user → `/login?next=` |
| 2.5 | Forgot/reset password (`password_reset_tokens`, 30-min single-use link; until 8.1 exists, log the link with the console logger) | P2 | 2.1 | Reset works end to end |
| 2.6 | Email verification on sign up | P3 | 8.1 | Unverified users see a banner; booking requires verified email |

## Phase 3 — Barber onboarding and shop management (P1) → **M1**

| ID | Task | Pri | Needs | Done when |
|---|---|---|---|---|
| 3.1 | Cloudinary signed upload endpoint `POST /uploads/signature` + reusable `<ImageUploader>` component (type/size checks) | P1 | 2.2 | Image uploads straight to Cloudinary from the browser |
| 3.2 | Shop API: create (status `pending`, auto-create default staff), get own shop, update; slug generation; ownership checks | P1 | 2.2 | Barber can only edit own shop (403 test) |
| 3.3 | Address → lat/lng via Nominatim (rate-limited, cached) with manual pin override | P2 | 3.2 | Saving an address fills the map pin; user can drag it |
| 3.4 | Shop hours API (`PUT /barber/shop/hours`, 7 rows) and time-off API (shop or staff) | P1 | 3.2 | Validation: closes_at > opens_at; overlapping time off rejected |
| 3.5 | Services CRUD (name, category, duration, price, active) | P1 | 3.2 | CRUD + 403 tests |
| 3.6 | Staff CRUD + assign services to staff | P2 | 3.5 | Staff list shows their services |
| 3.7 | Photos: logo, cover, gallery (max 10), delete also removes from Cloudinary | P1 | 3.1, 3.2 | Limit enforced |
| 3.8 | Page `/barber/onboarding` wizard: details → address + map → hours → services → photos → submit | P1 | 3.2–3.7 | New barber completes setup; shop is `pending` |
| 3.9 | Barber layout (sidebar) + pages `/barber/shop`, `/barber/services`, `/barber/staff`, `/barber/hours`, `/barber/settings`; pending/rejected banner | P1 | 3.8 | All editors work and save |

## Phase 4 — Public browsing and search (P1)

| ID | Task | Pri | Needs | Done when |
|---|---|---|---|---|
| 4.1 | `GET /shops` (approved only): search by name/city/area (trigram), filters service/category, price range, min rating, open now; sort rating/price/distance; pagination | P1 | 3.9 | API tests per filter |
| 4.2 | `GET /shops/:slug` public profile (services, staff, hours, photos, rating, open-now flag) | P1 | 4.1 | Pending/suspended shops return 404 |
| 4.3 | Home page `/`: hero search (city + service), top-rated shops, how it works, become-a-partner CTA | P1 | 4.1 | Server-rendered, Lighthouse ≥ 80 |
| 4.4 | `/shops` results page: filter sidebar (sheet on mobile), shop cards, pagination, URL-synced filters | P1 | 4.1 | Filters reflected in URL and shareable |
| 4.5 | `/shops/[slug]` page: gallery, about, services & prices, staff, hours with open/closed now, Leaflet map, reviews list, sticky **Book now** | P1 | 4.2 | `generateMetadata` sets title/description/OG image |
| 4.6 | Map view of results + "near me" (browser location, radius 2/5/10 km, Haversine in SQL) | P2 | 4.4 | Toggle list/map; distance sort works |
| 4.7 | Favourites: API + heart button + `/account/favourites` | P2 | 4.5 | Add/remove persists |

## Phase 5 — Slots and booking (P1)

| ID | Task | Pri | Needs | Done when |
|---|---|---|---|---|
| 5.1 | `slot-engine.ts` pure functions `generateSlots`, `canTransition` + thorough unit tests (ARCHITECTURE §8) | P1 | 3.4, 3.6 | ≥ 15 unit tests incl. closed days, time off, multi-service, min notice, max days ahead |
| 5.2 | `GET /shops/:id/slots` endpoint | P1 | 5.1 | Returns slots in < 150 ms on seed data |
| 5.3 | `POST /bookings` in a transaction; 409 `SLOT_TAKEN` on `23P01`; auto-confirm vs pending | P1 | 5.2 | **Concurrency test**: 2 parallel requests → one 201, one 409 |
| 5.4 | Booking flow `/book/[shopSlug]`: services → staff (optional, "any") → date picker + slot grid → summary + note → confirm; handles 409 by refreshing slots | P1 | 5.3 | Full booking in the browser in < 60 s |
| 5.5 | `/book/success/[id]` confirmation: details, add-to-calendar (.ics), directions link | P2 | 5.4 | .ics downloads |
| 5.6 | Customer `/account/bookings` (upcoming/past tabs) and `/account/bookings/[id]`; cancel (≥ 2 h before) and reschedule (same checks) | P1 | 5.3 | Rules enforced in API; tests |
| 5.7 | Book again (prefill services) | P3 | 5.6 | One click opens flow with services selected |

## Phase 6 — Barber booking management (P1) → **M2**

| ID | Task | Pri | Needs | Done when |
|---|---|---|---|---|
| 6.1 | Barber bookings API: list with filters; confirm, complete, no-show, cancel (with reason); status rules via `canTransition` | P1 | 5.3 | 403 for other shops' bookings |
| 6.2 | `/barber/calendar`: day/week view per staff, colour by status, actions on click | P1 | 6.1 | Actions update instantly (optimistic) |
| 6.3 | `/barber/bookings` table with filters and customer search | P1 | 6.1 | Paginated |
| 6.4 | Walk-in booking (blocks a slot, no customer account needed) | P2 | 6.1 | Walk-in removes the slot from public availability |
| 6.5 | `/barber` dashboard: today's bookings, next customer, this week count, average rating, status banner | P1 | 6.1 | Numbers match DB |

## Phase 7 — Reviews (P1)

| ID | Task | Pri | Needs | Done when |
|---|---|---|---|---|
| 7.1 | `POST /bookings/:id/review` (only own completed booking, once), update `avg_rating`/`review_count` in the same transaction | P1 | 6.1 | Tests: not completed → 403; second review → 409 |
| 7.2 | Review form in `/account/bookings`, `/account/reviews` (edit within 7 days) | P1 | 7.1 | Rating shows on shop page |
| 7.3 | Barber reply (one per review) + `/barber/reviews` page | P2 | 7.1 | Reply shows under review |
| 7.4 | Report review (logged-in users); `report_count` | P1 | 7.1 | Appears in admin moderation queue |

## Phase 8 — Notifications (P1)

| ID | Task | Pri | Needs | Done when |
|---|---|---|---|---|
| 8.1 | `lib/email.ts` with `console`, `resend`, `smtp` providers; simple HTML templates | P1 | 0.4 | Switching `EMAIL_PROVIDER` changes delivery, no code change |
| 8.2 | Emails on booking created/confirmed/rescheduled/cancelled (customer + barber) and shop approved/rejected | P1 | 8.1, 6.1 | Sent after transaction commits; failures logged, never block the request |
| 8.3 | In-app notifications API + navbar bell (poll every 60 s, mark read) | P2 | 8.2 | Unread count updates |
| 8.4 | Reminder job endpoint `POST /jobs/reminders` (24 h + 1 h, idempotent) + `x-cron-secret`; `node-cron` locally; GitHub Actions schedule file | P2 | 8.2 | Running twice sends each reminder once |

## Phase 9 — Admin panel (P1) → **M3**

| ID | Task | Pri | Needs | Done when |
|---|---|---|---|---|
| 9.1 | Admin layout (sidebar) + `admin_logs` helper that records every admin action | P1 | 2.4 | Every admin mutation writes a log row |
| 9.2 | `/admin/shops` (tabs Pending/Approved/Suspended) + `/admin/shops/[id]`: approve, reject with reason, suspend, reactivate | P1 | 9.1, 8.2 | Approved shop appears in search; barber gets email |
| 9.3 | `/admin/users`: search, filter by role, deactivate/reactivate (deactivated users cannot log in) | P1 | 9.1 | Test: deactivated login → 403 |
| 9.4 | `/admin/reviews`: reported reviews and photos; hide/keep | P1 | 7.4, 9.1 | Hidden reviews vanish publicly and rating recalculates |
| 9.5 | `/admin` dashboard: totals, bookings-over-time chart (Recharts), top shops | P1 | 9.1 | Numbers match DB |
| 9.6 | `/admin/bookings` with filters | P2 | 9.1 | Paginated |
| 9.7 | `/admin/categories` (categories + cities) | P2 | 9.1 | Used by search filters |
| 9.8 | `/admin/logs` activity log viewer | P2 | 9.1 | Filter by admin/action/date |

## Phase 10 — RAG chatbot (P1) → **M4**

| ID | Task | Pri | Needs | Done when |
|---|---|---|---|---|
| 10.1 | `lib/llm.ts`: chat model + embeddings from env (Gemini default, Groq optional); fake implementations for tests | P1 | 0.4 | Swapping `LLM_PROVIDER` works |
| 10.2 | Ingestion service: load (md/txt/pdf), split, embed, store chunks with metadata; delete-then-insert per source | P1 | 10.1, 1.3 | Unit tests with fake embeddings |
| 10.3 | Shop indexer: build one text doc per approved shop; index on approve/update; `POST /jobs/reindex-shops` | P1 | 10.2, 9.2 | Editing services updates chunks |
| 10.4 | Admin `/admin/chatbot`: upload KB files (to Cloudinary as raw files or stored text), list docs with status, re-index button | P1 | 10.2, 9.1 | Uploaded FAQ becomes searchable |
| 10.5 | `POST /chat` (SSE): condense → extract filters → filtered vector search → threshold fallback → answer with citations → `sources` event → save `chat_messages`; rate limit 20/min | P1 | 10.3 | Answers cite sources; unknown questions get the fallback |
| 10.6 | Chat widget (floating button, all public/customer pages): streaming text, source links, thumbs up/down | P1 | 10.5 | Works on mobile |
| 10.7 | `/help` page from KB FAQs (same content the bot uses) | P2 | 10.4 | — |
| 10.8 | Admin chat logs: unanswered questions, ratings | P2 | 10.5 | Filter by rating/unanswered |
| 10.9 | Eval script: 30 Q&A pairs in `apps/api/eval/`, prints accuracy | P2 | 10.5 | ≥ 85% and no invented answers on "not in KB" questions |

## Phase 11 — Polish (P2)

| ID | Task | Pri | Needs | Done when |
|---|---|---|---|---|
| 11.1 | Loading skeletons, empty states, error boundaries on every page; 404/403 pages | P2 | 9.5 | No blank screens |
| 11.2 | SEO: metadata on all public pages, `sitemap.ts`, `robots.ts`, OG images | P2 | 4.5 | Valid sitemap with shop URLs |
| 11.3 | Accessibility pass (labels, focus, contrast) and mobile check at 360 px | P2 | 11.1 | Lighthouse a11y ≥ 90 |
| 11.4 | Static pages `/about`, `/contact`, `/terms`, `/privacy` | P3 | 4.3 | — |
| 11.5 | Playwright E2E: customer books → barber confirms/completes → customer reviews; admin approves a shop | P2 | 9.2 | Runs in CI |
| 11.6 | Sign in with Google | P3 | 2.4 | — |
| 11.7 | `/account/profile` (name, phone) + `PATCH /auth/me` (added in spec 11) | P2 | 2.1 | User menu "Profile" no longer 404s |
| 11.8 | Carry-over review fixes from Phases 3–10 (added in spec 11) | P2 | — | Each fix has a regression test |

## Phase 12 — Deployment (free) → **M5**

| ID | Task | Pri | Needs | Done when |
|---|---|---|---|---|
| 12.1 | Neon (or Supabase) database; enable extensions; run migrations + seed demo data | P1 | 10.6 | Remote DB seeded |
| 12.2 | Deploy API to Render free (build, migrate on deploy, health check) | P1 | 12.1 | `/api/v1/health` ok on Render URL |
| 12.3 | Deploy web to Vercel; set `API_URL` for rewrites; verify cookies work end to end | P1 | 12.2 | Login + booking work on the live site |
| 12.4 | GitHub Actions cron for `/jobs/reminders` and `/jobs/reindex-shops` | P2 | 12.2 | Workflow runs on schedule |
| 12.5 | README: screenshots, architecture diagram, features, demo accounts (customer/barber/admin), local setup, free-tier notes (cold start on Render) | P1 | 12.3 | Someone can run it locally from the README |

---

## Pages by priority

| Pri | Area | Pages | Built in |
|---|---|---|---|
| P0 | Auth | `/login`, `/register`, `/403`, `404` | 2.3, 2.4 |
| P1 | Barber | `/barber/onboarding`, `/barber`, `/barber/shop`, `/barber/services`, `/barber/hours`, `/barber/calendar`, `/barber/bookings`, `/barber/settings` | 3.8, 3.9, 6.2, 6.3, 6.5 |
| P1 | Public | `/`, `/shops`, `/shops/[slug]` | 4.3–4.5 |
| P1 | Customer | `/book/[shopSlug]`, `/account/bookings`, `/account/bookings/[id]`, `/account/reviews`, `/account/profile` | 5.4, 5.6, 7.2 |
| P1 | Admin | `/admin`, `/admin/shops`, `/admin/shops/[id]`, `/admin/users`, `/admin/reviews`, `/admin/chatbot` | 9.2–9.5, 10.4 |
| P1 | Everywhere | Chat widget | 10.6 |
| P2 | Barber | `/barber/staff`, `/barber/reviews` | 3.6, 7.3 |
| P2 | Customer | `/book/success/[id]`, `/account/favourites` | 5.5, 4.7 |
| P2 | Admin | `/admin/bookings`, `/admin/categories`, `/admin/logs` | 9.6–9.8 |
| P2 | Public | `/help`, `/forgot-password`, `/reset-password` | 10.7, 2.5 |
| P3 | Public | `/about`, `/contact`, `/terms`, `/privacy` | 11.4 |

---

## Definition of done (every task)

- Meets its **Done when** criteria
- API routes have Zod validation, role/ownership checks and Supertest tests (incl. a 403 case)
- UI has loading, empty and error states and works at 360 px width
- `npm run lint`, `npm run typecheck`, `npm test` pass
- No secrets committed; new env vars added to `.env.example`
- `MEMORY.md` updated

---

## Prompt template to start a Claude Code session

```text
Read ARCHITECTURE.md, BUILDPLAN.md and MEMORY.md.
Do the next task from BUILDPLAN.md whose dependencies are done (or: do task 5.3).
Follow ARCHITECTURE.md exactly and use only free services.
Write tests, run lint/typecheck/tests, then update MEMORY.md and commit.
Stop after this task and summarise what you did and anything I need to do (keys, accounts).
```
