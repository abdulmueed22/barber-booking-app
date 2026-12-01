# MEMORY.md — Build progress and project memory

> **For Claude Code:** Read this file at the start of every session and update it at the end.
> It is the only record of what has been done. Keep it short and factual.
> - Tick tasks only when their **Done when** criteria in `BUILDPLAN.md` pass, along with lint, typecheck and tests
> - Never delete history. Add new entries at the **top** of the session log
> - Record every decision that changes or clarifies `ARCHITECTURE.md` in the *Decisions log*
>
> Status: ⬜ not started · 🟡 in progress · ✅ done · ⏭ deferred · ⛔ blocked (say why under Known issues)

---

## Current status

- **Current phase:** Phase 11 — Polish **Reviewed** (PASS WITH NOTES, `docs/reviews/phase-11-review.md`). Next: Phase 12 — Deployment (M5)
- **Next task:** `/spec-phase 12`. Human: `npm run db:seed` then `npm run chat:index -w @barber/api` (test runs reset the dev DB), manual testing, 11.5 Playwright done locally 2026-12-01 (`npm run e2e`); optionally a Google OAuth client. README at project completion. Still open: geocoder decision, push `main` so CI runs (0.3, 0.6), Phase 5 human checks
- **Next pipeline step:** `/spec-phase 12`
- **Last milestone reached:** M4 (2026-11-30, Phase 10 reviewed)
- **Live URLs:** web: — · api: —
- **Demo accounts (seed):** admin@demo.com / customer@demo.com / barber@demo.com, password set in seed (do not reuse real passwords)

### Milestones

- ✅ **M1** App runs: register, log in, barber creates shop (end of Phase 3) — verified live 2026-11-18; Nominatim search still open
- ✅ **M2** Core product: search + booking + barber booking management (end of Phase 6) — checked live and reviewed 2026-11-23
- ✅ **M3** Feature-complete without AI: reviews, notifications, admin (end of Phase 9) — reviewed 2026-11-24; live Chrome checks of Phases 7–9 still open
- ✅ **M4** RAG chatbot live (end of Phase 10) — reviewed 2026-11-30; eval 30/30
- ⬜ **M5** Deployed on free hosting, README done (end of Phase 12)

### Phase pipeline

Each phase goes spec → build → review (see `CLAUDE.md` §2). Spec values: ⬜ · Draft · Approved.
Build and Review values: ⬜ · 🟡 · ✅. A phase starts only when the previous phase's Review is ✅.

| Phase | Spec (`/spec-phase`) | Build (`/build-phase`) | Review (`/review-phase`) | Spec file |
|---|---|---|---|---|
| 0 Setup | Approved | ✅ | ✅ | `docs/specs/phase-00-setup.md` |
| 1 Database | Approved | ✅ | ✅ | `docs/specs/phase-01-database.md` |
| 2 Auth and RBAC | Approved | ✅ | ✅ | `docs/specs/phase-02-auth.md` |
| 3 Barber shop (M1) | Approved | ✅ | ✅ | `docs/specs/phase-03-barber-shop.md` |
| 4 Public browsing | Approved | ✅ | ✅ | `docs/specs/phase-04-public-browsing.md` |
| 5 Slots and booking | Approved | ✅ | ✅ | `docs/specs/phase-05-booking.md` |
| 6 Barber bookings (M2) | Approved | ✅ | ✅ | `docs/specs/phase-06-barber-bookings.md` |
| 7 Reviews | Approved | ✅ | ✅ | `docs/specs/phase-07-reviews.md` |
| 8 Notifications | Approved | ✅ | ✅ | `docs/specs/phase-08-notifications.md` |
| 9 Admin panel (M3) | Approved | ✅ | ✅ | `docs/specs/phase-09-admin.md` |
| 10 RAG chatbot (M4) | Approved | ✅ | ✅ | `docs/specs/phase-10-rag-chatbot.md` |
| 11 Polish | Approved | ✅ | ✅ | `docs/specs/phase-11-polish.md` |
| 12 Deployment (M5) | ⬜ | ⬜ | ⬜ | — |

---

## Task tracker

### Phase 0 — Setup
- ✅ 0.1 Monorepo (npm workspaces)
- ✅ 0.2 TS strict, ESLint, Prettier, .env.example
- 🟡 0.3 Docker Compose Postgres (pgvector image) — written; verify via CI (no local Docker)
- ✅ 0.4 Express skeleton + health check
- ✅ 0.5 Next.js skeleton + /api rewrite
- 🟡 0.6 Vitest, Supertest, GitHub Actions CI — tests pass locally; awaiting first CI run after push

### Phase 1 — Database
- ✅ 1.1 Drizzle + extensions migration
- ✅ 1.2 All table schemas
- ✅ 1.3 Exclusion constraint + checks + HNSW index
- ✅ 1.4 Seed script
- ✅ 1.5 Shared enums and Zod schemas

### Phase 2 — Auth and RBAC
- ✅ 2.1 Register/login/logout/refresh/me
- 🟡 2.2 authenticate/authorize middleware + login rate limit
- 🟡 2.3 Login/register pages, auth hook, navbar
- ✅ 2.4 Next.js route protection, /403, auto refresh
- ✅ 2.5 Forgot/reset password (P2)
- ✅ 2.6 Email verification (P3) — built in Phase 8

### Phase 3 — Barber onboarding and shop (→ M1)
- ✅ 3.1 Cloudinary signed uploads + ImageUploader
- ✅ 3.2 Shop create/update API + default staff
- ✅ 3.3 Nominatim geocoding + manual pin (P2)
- ✅ 3.4 Hours + time off API
- ✅ 3.5 Services CRUD
- ✅ 3.6 Staff CRUD + staff services (P2)
- ✅ 3.7 Logo, cover, gallery photos
- ✅ 3.8 /barber/onboarding wizard
- ✅ 3.9 Barber layout + shop/services/staff/hours/settings pages

### Phase 4 — Public browsing
- ✅ 4.1 GET /shops search + filters
- ✅ 4.2 GET /shops/:slug
- ✅ 4.3 Home page
- ✅ 4.4 /shops results page
- ✅ 4.5 /shops/[slug] profile page
- ✅ 4.6 Map view + near me (P2)
- ✅ 4.7 Favourites (P2)

### Phase 5 — Slots and booking
- ✅ 5.1 Slot engine + unit tests
- ✅ 5.2 GET slots endpoint
- ✅ 5.3 POST /bookings + concurrency test
- ✅ 5.4 Booking flow page
- ✅ 5.5 Booking success page + .ics (P2)
- ✅ 5.6 My bookings, cancel, reschedule
- ✅ 5.7 Book again (P3)

### Phase 6 — Barber booking management (→ M2)
- ✅ 6.1 Barber bookings API + status actions
- ✅ 6.2 /barber/calendar
- ✅ 6.3 /barber/bookings
- ✅ 6.4 Walk-in booking (P2)
- ✅ 6.5 /barber dashboard

### Phase 7 — Reviews
- ✅ 7.1 Create review + rating aggregate
- ✅ 7.2 Review form + /account/reviews
- ✅ 7.3 Barber reply + /barber/reviews (P2)
- ✅ 7.4 Report review (admin queue page checked in 9.4; Phase 7 tests its query)

### Phase 8 — Notifications
- 🟡 8.1 Email service (console/resend/smtp)
- ✅ 8.2 Booking + shop status emails
- ✅ 8.3 In-app notifications bell (P2)
- ✅ 8.4 Reminder job + cron (P2)

### Phase 9 — Admin panel (→ M3)
- ✅ 9.1 Admin layout + admin_logs helper
- 🟡 9.2 Shop approval pages
- 🟡 9.3 User management
- 🟡 9.4 Review/photo moderation
- 🟡 9.5 Admin dashboard
- 🟡 9.6 Admin bookings (P2)
- 🟡 9.7 Categories + cities (P2)
- 🟡 9.8 Activity log viewer (P2)

### Phase 10 — RAG chatbot (→ M4)
- ✅ 10.1 lib/llm.ts (Gemini/Groq + fakes)
- ✅ 10.2 Ingestion service
- ✅ 10.3 Shop indexer + reindex job
- ✅ 10.4 /admin/chatbot knowledge base
- ✅ 10.5 POST /chat SSE pipeline
- ✅ 10.6 Chat widget
- ✅ 10.7 /help page (P2)
- ✅ 10.8 Admin chat logs (P2)
- ✅ 10.9 Eval script (P2)

### Phase 11 — Polish
- ✅ 11.1 Loading/empty/error states `7d10c53`
- ✅ 11.2 SEO, sitemap, robots `ae34b1b`
- ✅ 11.3 Accessibility + mobile pass `c377493`
- ✅ 11.4 Static pages (P3) `289a5be`
- ✅ 11.5 Playwright E2E (2026-12-01, local): 40 functional + 18 axe specs in `e2e/`; CI job not added yet → Phase 12
- ✅ 11.6 Google sign-in (P3) `7f865ed` — live check waits for a Google OAuth client
- ✅ 11.7 /account/profile (added in spec 11) `21c4229`
- ✅ 11.8 Carry-over review fixes (added in spec 11) `dbfd736`

### Phase 12 — Deployment (→ M5)
- ⬜ 12.1 Neon DB + migrate + seed
- ⬜ 12.2 API on Render
- ⬜ 12.3 Web on Vercel + cookie check
- ⬜ 12.4 GitHub Actions cron
- ⬜ 12.5 README

---

## External accounts and keys (free tiers)

Record only **whether** each is set up, never the secret values.

| Service | Purpose | Set up? | Env vars |
|---|---|---|---|
| Cloudinary | Images | ✅ (2026-11-25, verified with Cloudinary ping; web var not needed) | CLOUDINARY_* , NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME |
| Google AI Studio (Gemini) | LLM + embeddings | ✅ (2026-11-26; `gemini-3.5-flash-lite`, `gemini-embedding-001`) | GOOGLE_API_KEY, LLM_MODEL |
| Groq (optional) | Backup LLM | ✅ (2026-11-26; `openai/gpt-oss-20b`; free daily quota ran out once during the eval) | GROQ_API_KEY, GROQ_MODEL |
| Resend / Brevo / Gmail SMTP | Email | ⬜ | EMAIL_PROVIDER, RESEND_API_KEY or SMTP_* |
| Neon or Supabase | Production Postgres | ⬜ | DATABASE_URL |
| Render | API hosting | ⬜ | (dashboard env vars) |
| Vercel | Web hosting | ⬜ | API_URL, JWT_ACCESS_SECRET |
| cron-job.org (optional) | Scheduled jobs | ⬜ | CRON_SECRET |

---

## Decisions log

Newest first. Format: `YYYY-MM-DD: decision (reason). ARCHITECTURE.md updated? yes/no`

- 2026-12-01: `--destructive-text` token (light `#DC2626`, dark `#F87171`) for red text/outline buttons; `text-destructive` stays for fills only. Proxy guest-only redirect honours a safe `?next=` (login/register race). Playwright: projects `e2e` / `screenshots` / `showcase`, one worker, DB helper gated by `E2E_ALLOW_DB=1`. ARCHITECTURE.md updated? no (CLAUDE.md §5 note added)
- 2026-11-30: Phase 11 build rules: Google sign-in = OAuth code + PKCE in Express via the Next.js rewrite, signed `oauth_state` cookie, `jose` JWKS check, link by verified email, admins refused, off without `GOOGLE_CLIENT_*`; `users.password_hash` nullable + `google_sub` + `users_has_credential` (migration 0009); `PATCH /auth/me` for customers/barbers; route rules in `@barber/shared`; default OG image from route `/og` (file-based OG would override shop covers); `sitemap.ts` request-time with static fallback; one `<main id=main>` + skip link per layout (SidebarInset is a div); `--success-text/--warning-text/--info-text` tokens for dark mode (CLAUDE.md §5); 44 px hit areas via `::after` on small buttons/switches; 24 h reminder words the day by shop-local date instead of narrowing the window. ARCHITECTURE.md updated? yes (§6, §7, §12, §13)

- 2026-11-30: Phase 11 spec approved with §6 answers as proposed: 11.7 profile page and 11.8 carry-over fixes added; soft 404 kept; static contact page; Google sign-in behind env flag, admins refused; light default theme; dark-mode status text tokens allowed; 11.5 Playwright (and the axe spec) deferred by the human until after manual testing. ARCHITECTURE.md updated? no (in the build)

- 2026-11-26: Phase 10 build rules: vector store = pgvector in the app Postgres; one active KB document replaced after the new one indexes; KB text in `kb_documents.content`; one rewrite+filters JSON call; `CHAT_MIN_SIMILARITY` default 0.55 (calibrated: on-topic 0.60–0.71, off-topic 0.47–0.63) with NO_ANSWER for the overlap and off-topic; Groq fallback also on 401/403/404 (retired models); breaker 5 min after quota; one barber-router hook re-indexes shops; `LLM_PROVIDER=fake` for dev/tests; `GROQ_MODEL` env var. ARCHITECTURE.md updated? yes (§7, §11, §13)
- 2026-11-26: Phase 10 spec approved with §6 answers as proposed: KB text stored in Postgres (no Cloudinary), one rewrite+filters LLM call, widget everywhere except /barber and /admin, relax filters once when no shop matches, guest chat logs kept, threshold tuned by eval; KB holds one active file and a new upload replaces all earlier documents after it indexes; Gemini `gemini-3.5-flash-lite` primary with Groq `openai/gpt-oss-20b` fallback, breaker + 503 `CHAT_UNAVAILABLE` "chatbot is down". ARCHITECTURE.md updated? no (in the build, §7/§11/§13)
- 2026-11-24: Phase 9 build rules: one `/api/v1/admin` router (authenticate + admin + no-store); every admin write is a guarded update plus one `admin_logs` row in the same transaction (`details.label` snapshot); `cities` table drives `GET /shops/cities` (active cities with public shops, case-insensitive match on free-text `shops.city`), city rename renames matching shops; moderation queue = reports newer than `reviews.moderated_at`; `ShopEvents.suspended/reactivated`; platform zone `Asia/Karachi` for admin stats and date filters; bookings chart plots one series (dataviz validator rejected gold + grey). ARCHITECTURE.md updated? yes (§5, §7, §8, §10)
- 2026-11-24: Phase 9 spec approved with §6 answers as proposed: `cities` table drives the filter list while the barber city stays free text with suggestions; `ShopEvents` gains `suspended`/`reactivated`; no auto-cancel of bookings on suspend or deactivate; no photo reports (Photos tab lists every upload); "remove user" = deactivate; migration renumbered to `0007_admin`. ARCHITECTURE.md updated? no (in the build, §5/§7/§8)
- 2026-11-24: Phase 8 build rules recorded: one `EmailSender` (console/resend via fetch/smtp pooled Nodemailer), templates pure with escaped values and `EMAIL_COLORS` as the only copied hex; background notifier (`setImmediate` queue + `drain()`, ids-only failure logs, bell rows then emails); bell polls `GET /notifications?limit=10` every 60 s with `meta.unreadCount`; reminders claim-then-send with `FOR UPDATE SKIP LOCKED`, at most once, partial index `bookings_reminder_due_idx`; `ENABLE_LOCAL_CRON` dev-only; email verification required only for `POST /bookings`. ARCHITECTURE.md updated? yes (§6, §10, §13)
- 2026-11-24: `CRON_SECRET=change-me` is accepted outside production so a fresh `.env` starts; production refuses it and needs 16+ chars (spec 8 §8 note 1). `formatPrice` moved to `@barber/shared`. ARCHITECTURE.md updated? yes (§13)

- 2026-11-23: Phase 8 spec approved with §6 answers as proposed: no email to a barber for their own confirm/cancel (customer still gets receipts of own actions), console email in production only warns at startup, notification settings left out (later with `/account/profile`), migration marks existing users verified, reminders for confirmed bookings only, reminders claim-then-send (at-most-once). ARCHITECTURE.md updated? no (in the build, §6/§10/§13)
- 2026-11-23: Phase 7 review rules recorded in ARCHITECTURE §8: own completed booking once, 7-day edit window that keeps the reply, `recalcShopRating` under `lockShop` in the same transaction (Phase 9 hide must call it), one guarded barber reply at `/barber/reviews/:id/reply` (SRS path moved under the barber router), one report per user with `report_count + 1`, no auto-hide, moderation queue `report_count > 0 AND NOT is_hidden`. ARCHITECTURE.md updated? yes (§8)
- 2026-11-23: Phase 7 spec approved with §6 answers as proposed: comment optional, no time limit after the visit, an edit keeps the barber reply, reply editable but not deletable, 7.4 ticked now with its queue page checked in 9.4. ARCHITECTURE.md updated? yes (§8, in the build)
- 2026-11-19: Phase 5 booking rules recorded in ARCHITECTURE §8: slots route public + `no-store` + 120/min per IP; customer row lock, 10 upcoming max (`BOOKING_LIMIT`), no overlapping active bookings (`BOOKING_OVERLAP`), any-staff savepoint fallback on `23P01`, `SLOT_UNAVAILABLE` vs `SLOT_TAKEN`, `BookingEvents` hook after commit, reschedule back to `pending` at manual-confirm shops. ARCHITECTURE.md updated? yes (§8)
- 2026-11-19: Slot lookup perf (NFR-06) is measured as server time on the remote dev DB (two round trips subtracted, median asserted, `PERF=1`); the wall-clock check moves to the deployed stack (12.x). ARCHITECTURE.md updated? no (spec 5 §8)
- 2026-11-23: Barber action rules (status then time; no 2 h cutoff; required cancel reason; guarded update; `BOOKING_NOT_STARTED`), walk-in rules (approved shops, 5-min starts, 30 min back, inside hours, no min notice) and `BookingEvents.confirmed`. ARCHITECTURE.md updated? yes (§8)
- 2026-11-23: Phase 6 spec approved with §6 answers as proposed: barber sees customer name/phone/email for own-shop bookings; confirm any time while pending, complete/no-show only after start, cancel pending any time and confirmed only before start; no direct pending → completed; walk-ins approved shops only, 5-min starts inside hours, 30 min back to maxDaysAhead ahead, min notice ignored; no undo of final statuses; "this week" = Mon–Sun shop-local excluding cancelled. ARCHITECTURE.md updated? no (done in /build-phase 6, §8)
- 2026-11-19: Phase 5 spec approved with §6 answers as proposed: custom date strip (no react-day-picker); reschedule at a manual-confirm shop returns the booking to `pending`; max 10 upcoming bookings per customer and 20 booking changes/min per user; no overlapping active bookings per customer across shops (`BOOKING_OVERLAP`); Claude runs the live checks in Chrome. ARCHITECTURE.md updated? no (done in /build-phase 5, §8)
- 2026-11-18: Public pages use Cache Components (`'use cache'` fetchers with `cacheLife('minutes')`, data inside `<Suspense>` after `params`/`searchParams`/`connection()`), so `next build` never calls the API; request-time `notFound()` keeps HTTP 200 + `noindex`. ARCHITECTURE.md updated? yes (§12)
- 2026-11-18: Public read routes `GET /shops*`: visibility = approved shop + active owner, same body for every visitor, `Cache-Control: public, max-age=60`, no per-IP rate limit (server components share one IP). ARCHITECTURE.md updated? yes (§5)
- 2026-11-18: `next/image` uses a custom Cloudinary loader (`src/lib/cloudinary-loader.ts`) instead of the Next.js optimizer; LCP images use `loading="eager"` + `fetchPriority="high"` (`priority` is deprecated in Next 16). ARCHITECTURE.md updated? no (spec 4 §8; §9 already says Cloudinary transforms + next/image)
- 2026-11-18: Phase 4 spec approved with §6 answers as proposed: public shops need `status = 'approved'` and an active owner; public pages cached by Next.js `cacheLife('minutes')`, no on-demand revalidation in v1; read-only `GET /shops/:id/reviews` built in Phase 4; Claude runs Lighthouse in Chrome on a production build. ARCHITECTURE.md updated? no (done in /build-phase 4)
- 2026-11-18: Refresh reuse detection only applies to rotated tokens (`replaced_by_id` set); a token revoked without a successor (logout, password change, reset) answers 401 without revoking other sessions (a stale device must not log out the session that just changed the password). ARCHITECTURE.md updated? yes (§6)
- 2026-11-18: Upload signature is barber-only, folder `barber-booking/shops/<shopId>/<purpose>`; the API verifies every saved asset via the Admin API and stores Cloudinary's `secure_url`. ARCHITECTURE.md updated? yes (§9)
- 2026-11-18: Phase 3 spec approved with all §6 answers as proposed: `shops.submitted_at` marks submitted vs draft shops; upload signature is barber-only in Phase 3; new shops default to Mon–Sat 10:00–20:00, Sunday closed; editing an approved shop does not trigger re-approval; add `POST /auth/change-password`; no per-staff weekly days in v1 (staff time off instead). ARCHITECTURE.md updated? yes (§7, §9, §13)
- 2026-11-18: `apps/web` dev/start run through `scripts/next-with-env.mjs`, which loads the root `.env` before Next.js (next dev resets process.env, so proxy.ts lost JWT_ACCESS_SECRET). ARCHITECTURE.md updated? no (spec phase 2 §8)
- 2026-11-18: Next.js 16 `proxy.ts` replaces `middleware.ts`; it also refreshes expired sessions itself. ARCHITECTURE.md updated? yes (§4, §6)
- 2026-11-18: Refresh tokens are HMAC-SHA256 hashed with `JWT_REFRESH_SECRET`; a rotated token may be reused for 30 s, later reuse revokes all of the user's sessions. ARCHITECTURE.md updated? yes (§6)
- 2026-11-18: New env vars `BCRYPT_COST`, `TRUST_PROXY_HOPS`; both JWT secrets now required, min 32 chars. ARCHITECTURE.md updated? yes (§13)
- 2026-11-17: Admins cannot open `/account`, `/book` or `/barber`; they manage all customers and barbers (list, approve shops, remove profiles) from `/admin` in Phase 9. ARCHITECTURE.md updated? no (spec phase 2, Phase 9 spec)
- 2026-11-17: Checks, uniques, trigram and HNSW indexes live in the Drizzle schema; only `no_staff_overlap` is custom SQL; CI drift check (`db:generate` + `git diff --exit-code`). ARCHITECTURE.md updated? yes (§7)
- 2026-11-17: New env vars `SEED_DEMO_PASSWORD`, `SEED_ALLOW_RESET` (seed only). ARCHITECTURE.md updated? yes (§13)
- 2026-11-17: Drizzle 0.45 (stable) instead of the 1.0 beta. ARCHITECTURE.md updated? no
- 2026-11-17: Schema has 21 tables (adds `review_reports`) and extra columns beyond the SRS (`shops.timezone/indexed_at/approved_at/*_public_id`, booking reminder/cancel/walk-in fields, etc.); human approved in the phase 1 spec. ARCHITECTURE.md updated? yes (§7)
- 2026-11-17: Node 22 LTS instead of Node 20 (Node 20 is end-of-life; human chose the installed version). `.nvmrc` = 22, CI and tsup target node22. ARCHITECTURE.md updated? yes (§3)
- 2026-11-17: Added `LOG_LEVEL` env var for pino (tests use `silent`). ARCHITECTURE.md updated? yes (§13)
- 2026-11-17: One root `.env` for local dev, loaded by the api (dotenv) and Next.js (`@next/env` loadEnvConfig). ARCHITECTURE.md updated? no (spec phase 0)
- 2026-11-17: Local dev DB is a free Neon dev branch for now (Docker not installed); docker-compose.yml kept for later and verified via CI's pgvector service. ARCHITECTURE.md updated? no
- 2026-11-17: Tooling pins: TypeScript 5.9 (typescript-eslint supports <6.1, so not TS 7) and ESLint 9 (React lint plugins do not support ESLint 10 yet). ARCHITECTURE.md updated? no
- 2026-11-17: Phase workflow adopted: each phase is spec → build → review via `/spec-phase`, `/build-phase`, `/review-phase`; review by separate `phase-reviewer` agent (quality gate per phase). ARCHITECTURE.md updated? no (documented in CLAUDE.md)
- 2026-11-17: Design system fixed: charcoal `#1C1917` + brass gold `#A16207` on stone neutrals, Playfair Display + Inter, Soft UI Evolution (from UI UX Pro Max). Tokens in CLAUDE.md §5. ARCHITECTURE.md updated? no (CLAUDE.md §5 is the source)
- 2026-11-17: Initial architecture set in ARCHITECTURE.md (Next.js + Express + PostgreSQL/pgvector, Drizzle, own JWT auth, Cloudinary, Gemini, free hosting). ARCHITECTURE.md updated? yes

---

## Known issues / blockers / TODO

- Phase 11 review (PASS WITH NOTES, all findings fixed in `dd47ffb`). Re-review **Lows**: a squatter's access JWT lives up to 15 min after a Google link clears the account (accepted, as for password change); a linked unverified account keeps the squatter's role and data (optional `auth_google_linked_unverified` log); no `SettingsView` test for the Google-only branch. Full API runs on Neon are flaky (ECONNRESET, 30 s timeouts; reviewer saw the booking concurrency test fail once then pass) — watch in CI
- Phase 11: **11.5 Playwright E2E deferred by the human** until after manual testing. Google sign-in live round trip not run (needs a free Google Cloud OAuth client; redirect URI `http://localhost:3000/api/v1/auth/google/callback`). Mobile Lighthouse performance below 80 on `/shops` (67) and the shop page (61) on the local stack (spec 11 §8 note 9) → re-measure in Phase 12. Port 4000 on this machine is used by another project (`E:
arcos`); the Phase 11 live checks ran this API on 4100 with a web build pointing at it
- ✅ Fixed in Phase 11 (`dbfd736`, 11.8 b/c). Was: Phase 10 review (PASS WITH NOTES): **Low** — the "Current knowledge base" card shows "None yet" while the live document re-indexes (it queries `status=indexed` only; pick a `processing` row with chunks or return it from the overview). **Low** — Delete is disabled in the UI for every `processing` row but the API allows deleting one stuck > 10 min; a millisecond race with a late indexing transaction on a stuck row could leave zero KB documents (fix: delete the `kb_documents` row before its chunks, or lock it first)
- Phase 10: the 360 px visual check of the chat widget was not done (the Chrome window would not resize); the phone Sheet path is covered by widget tests. NFR-07 measured ~3.3 s to first token locally against remote Neon; re-measure on the deployed stack (Phase 12). Phase 7 `ReportReviewButton` hydration mismatch fixed in Phase 11 (11.1, `useHydrated`). The full API suite (30+ min) was not re-run end to end in this build; affected files were run alone (see session log)
- Free-tier AI quota: Gemini flash-lite allows a few requests a minute, Groq `gpt-oss-20b` has a daily cap. The breaker turns exhaustion into "chatbot is down" (by design); the eval is paced (`EVAL_DELAY_MS`)
- ✅ Fixed in Phase 11 (`dbfd736`, 11.8 a/i): retired category kept on update; test pool timeout 30 s; (Phase 9 Low "5 queries" still open). Was: Phase 9 review (PASS WITH NOTES): **Medium** — a barber cannot save a service whose category an admin retired: the dialog keeps the "(retired)" category but `services/service.ts` `checkCategory` rejects inactive categories on update (should allow keeping the current one; add test "update keeps a retired category"). **Low** — `/admin/stats` runs 5 queries (spec allows 4; comment says four). **Low** — remote DB connection timeouts can fail a whole DB test file in `beforeAll` (raise test `connectionTimeoutMillis` or retry)
- Phase 9: live Chrome check (spec 9 §7) not run in the build (needs `npm run db:seed` on the shared dev DB). Flaky under full-suite load, pass alone: `jobs.db.test.ts` "sends the 24 h reminder once" (30 s timeout on remote DB), `reschedule-dialog.test.tsx` "confirms the new time". Full API suite now takes 30+ min (DB files run one at a time against Neon). The `0007` cities back-fill has no automated test
- ✅ Fixed in Phase 11 (`dbfd736`, 11.8 d). Was: Phase 8 review (Low): `reminders-service.sendOne` does not re-check `booking.status`; a booking cancelled between claim and send still gets a reminder. Skip (not failed) when status is not `confirmed`
- ✅ Fixed in Phase 11 (`dbfd736`, 11.8 e: day worded by shop-local date). Was: Phase 8 review (Low): a late 24 h run (outage, cold start, delayed schedule) sends "tomorrow at …" for a booking a few hours away; spec 8.4 rules 2 and 4 disagree. Narrow the window (e.g. `> now + 23h`) or word the subject by shop-local date
- ✅ Fixed in Phase 11 (`dbfd736`). Was: Phase 8 review (Low): `bookings-events.db.test.ts` has a no-op assertion `calls <= 2`; remove it or assert the job is still pending
- Test runs: never run two full API suites at once on the shared Neon DB; `seed.db.test.ts` truncates every table and breaks the other run (seen in the Phase 8 review)

- Phase 8 → 9.2: admin approve/reject must call `emitShopSafely(shopEvents, 'approved' | 'rejected', …)` after commit (`modules/shops/events.ts`; `AppDeps.shopEvents` is already wired to the notifier in `server.ts`). Its "barber gets email" criterion is checked in Phase 9
- Phase 8 → 9: migrations `0005_email_verification` and `0006_reminder_due_index` are taken; the draft Phase 9 spec's `0006_admin` must become `0007`. Phase 9 also plans a `bookings(starts_at)` index; the partial `bookings_reminder_due_idx` covers confirmed customer bookings only
- Phase 8: live check (spec 8 §7) not run: register → verify link in the API log → banner gone → book → both emails in the log → barber bell within 60 s → confirm → customer bell. Needs the dev servers and Chrome
- Phase 8: with `EMAIL_PROVIDER=console` no real email is sent; production logs `email_console_in_production` at startup until 12.x sets a provider

- Phase 7: the live Chrome check (spec 7 §7) was not run during the build: it needs `npm run db:seed` on the shared dev DB, and the C: drive was full. Do it in the review or by hand: customer@demo.com reviews the unreviewed completed booking and edits it; barber@demo.com replies on /barber/reviews; the reply and new rating show on the public shop page (after the ~1 min cache); a third user reports a review; dark mode and 360 px
- Machine: the C: drive ran out of space on 2026-11-23 (14 MB free). npm and Vitest write temp files there; the build ran with `TEMP`, `TMP` and `npm_config_cache` pointed at a folder on F:
- Phase 7: 9.4 must call `recalcShopRating` after hide and un-hide, and can reuse `listReportedReviews` from `modules/reviews/report-repository.ts`
- ✅ Fixed in Phase 11 (`dbfd736`, 11.8 j). Was: Phase 6 review (Low): `calendar` and `createWalkIn` load the shop twice (`getOwnShop` + `loadOwnShopForSlots`), one query over spec 6 rule 4; have `loadOwnShopForSlots` look up by owner and return status and id
- Phase 6 live check left a cancelled walk-in ("Live Check", Fade Studio, 23 Nov 5:00 PM) in the dev DB; the dev DB was not re-seeded, so the new seed demo (two barbers + walk-in today) appears only after `npm run db:seed`
- Phase 6: customer search uses `ILIKE` on joined user columns (fine on seed data); add a trigram index in 11.x if `GET /barber/bookings?q=` misses the 300 ms target at NFR-05 scale
- Phase 6: the 360 px layouts of the calendar, bookings list and dashboard were checked by component tests and at 640 px live, not at 360 px in a real browser
- Phase 5 live (remote Neon, ~300 ms per round trip): `POST /bookings` took 7.0 s and the shop fetch 5.2 s in the browser; about 17 s of waiting in a full booking. Fine for the 60 s target, but check on the deployed stack (12.x) and trim round trips if still slow
- Phase 5 human checks open: time a real booking under 60 s; import a downloaded `.ics` into Google Calendar
- Phase 5 live check left extra bookings in the dev DB (a cancelled one for `customer@demo.com` and two "conflict" bookings for another seeded customer at Fade Studio, Rizwan Ali, 21 and 23 Nov 16:00). `npm run db:seed` restores demo data
- This machine: the browser clock and the dev server clock disagree by several hours; the API's clock decides past/upcoming and the 2 h rule, the date strip's "today" uses the browser's
- ✅ Fixed in Phase 11 (11.3). Was: Booking card shop-name links are 24 px tall (the 44 px View button covers the same target); revisit in 11.3
- Web tests: in vitest 4, `mockClear`/`mockReset` before a rejecting mock makes a handled rejection fail the test (see `booking-success.test.tsx`); set implementations per test instead
- ✅ Fixed in Phase 11 (11.1, `retry()`). Was: Phase 4 review (Medium): `/shops` and `/shops/[slug]` `error.tsx` call `reset()`, which in Next 16.4 re-renders without refetching; use `retry()` so "Try again" reloads server data
- Kept by decision (spec 11 §6 Q3): soft 404 with `noindex`, excluded from the sitemap. Was: Phase 4 review (Medium): soft 404 (HTTP 200 + `noindex`) for unknown or pending shop slugs; pick up in 11.2 (proxy slug check or status-aware route)
- Phase 11 re-measured (spec 11 §8 note 9): home 85, shop page 61, results 67 on the local stack; re-measure on Vercel + Render in Phase 12. Was: Phase 4 review (Medium): mobile Lighthouse 73 on the shop page and 71 on results (NFR-08); pick up in 11.3 (e.g. cover image or preload in the prerendered shell)
- ✅ Fixed in Phase 11 (11.1). Was: Phase 4 review (Low): search box keeps the old text after the search chip or "Clear all" removes `q` (uncontrolled input); add `key={state.q ?? ''}`
- ✅ Fixed in Phase 11 (11.1). Was: Phase 4 review (Low): favourites page shows an empty grid after removing the last card on a later page; show "This page is empty" with a link to page 1
- Phase 4 review (Low): missing tests: HTTP `GET /shops?openNow=true`, relevance result order, `generateMetadata` calls `notFound()` for a missing shop
- ✅ Fixed in Phase 11 (11.3: 44 px rating link, dark status text tokens; "from 1 review" wording still open). Was: Phase 4 review (Low): shop hero rating link under 44 px; single-review rating reads "from 1 review"; `text-success` on the dark background is ~3.9:1 (dark mode has no switch yet)
- Phase 4: mobile Lighthouse performance is 73 on `/shops/fade-studio` and 71 on `/shops` (desktop 96/93, home 85 mobile). LCP is the streamed cover image from Cloudinary; NFR-08 not met for the shop page on mobile. Revisit in 11.3 (spec 4 §8)
- Phase 4: with Cache Components, an unknown or pending shop slug shows the not-found UI with `noindex` but HTTP 200 (the shell streams first). The API answers 404. A proxy slug check could give a real 404 in 11.2
- Phase 4: commit `ff2face` (4.1) alone does not typecheck the web app (a staged `git rm` of the health widget rode along); `97f0cb9` (4.3) fixes it. Every later commit is green
- Phase 4: the guest's `GET /auth/me` 401 is logged as a browser console error (Lighthouse best practices 96); Phase 2 behaviour
- Phase 2 review (Low): a stale pre-rotation refresh token that arrives after logout or reset within 30 s now triggers reuse detection (`revokeAllForUser` + `refresh_token_reuse` log). Safe, but can sign out other devices and log a false theft warning — partly fixed in Phase 3: a token revoked without a successor (logout, password change, reset) is now a plain 401, never reuse (spec 3 §8)
- ✅ Closed in Phase 11: reset and verify emails are sent without awaiting since Phase 8 (ARCHITECTURE §6). Was: Phase 2 review (Low): forgot-password response time differs for known vs unknown emails; move token creation and delivery off the request path in 8.1
- Phase 2 review (Low): untracked `.vscode/settings.json` fails `prettier --check` locally; add `.vscode/` to `.gitignore` and `.prettierignore`, or format it — `.vscode` added to `.prettierignore` in Phase 3
- Production `TRUST_PROXY_HOPS` must be set for Vercel → Render in task 12.3 (likely 2), or every user shares one login rate limit
- Phase 2 pages not yet viewed in a real browser at 360/768/1024/1440 px (spec 2 §8)
- Phase 3 live run 2026-11-18: wizard, Cloudinary upload + delete, editor pages at 1440 px and 360 px all pass. Still open: Nominatim live search (403 to every Node request from this machine, curl with the same UA gets 200; manual pin works), 768/1024 px and touch-opening the sheet menu
- ✅ Fixed in Phase 11 (11.3: wizard uses cards, time inputs `w-36`; dev warning not rechecked). Was: Phase 3 live UI issues: services table scrolls sideways in the narrow wizard card (use cards below `lg` there); time inputs `w-32` cut off "10:00 AM"; Next 16 dev warning "instant navigation" on `/barber`
- ✅ Fixed in Phase 11 (`dbfd736`, `barber-rbac.test.ts`). Was: Phase 3 review (Medium): 401/403 tests cover one route per module; add a table-driven role test over every `/barber/*`, `/uploads/signature`, `/geocode` route
- Phase 3 review (Medium): staff dialog, hours editor, booking rules and time-off dialog use local state instead of React Hook Form (unrecorded deviation); time-off range errors only in a top alert, not tied to fields
- ✅ Fixed in Phase 11 (11.3). Was: Phase 3 review (Medium): touch targets under 44 px: Retry buttons `size="sm"`, standalone Visible/Active switches in services and staff managers
- ✅ Fixed in Phase 11 (11.3). Was: Phase 3 review (Medium): Resubmit button in the rejected banner uses `bg-white text-foreground`, unreadable in dark mode; use tokens
- Phase 3 review (Low): Cancel during the signature request does not abort the upload (`signal.aborted` not checked)
- Phase 3 review (Low): a staff `photoPublicId` already used by another staff row is accepted, so deleting one can destroy the other's photo; `setBrand` read/write not in one transaction
- ✅ Fixed in Phase 11 (`dbfd736`, 11.8 g). Was: Phase 3 review (Low): duplicate `serviceIds` / `staffIds` reach the DB and return 409 CONFLICT instead of 400
- Phase 3 review (Low): geocode 5 s timeout starts after the queue wait, so a long queue is not bounded
- Local `next build` fails with `/_global-error` prerender (`useContext` of null) because `next.config.mjs` loads root `.env` with `NODE_ENV=development`. `NODE_ENV=production npx next build` passes. Decide in 12.x whether to set NODE_ENV in the build script or drop it from `.env`
- C: drive on this machine is full; `CLAUDE_CODE_TMPDIR=F:\claude-tmp` is set for the user. Two Claude sessions ran on this repo at once on 2026-11-18; run one session at a time (DB tests reset the shared Neon branch)

- First CI run (3fc999f) failed: jsdom override conflict + `LayoutProps` on clean checkout. Fixed in `cd155cd`, but that run was cancelled by `cancel-in-progress` when `8df18d7` was pushed. Confirm the `8df18d7` run (or the first Phase 1 push) is green to tick 0.3 and 0.6 (review note, Medium)
- CI actions bumped to v7 in task 1.1 (Node 20 deprecation warning); not yet run on GitHub
- Local `.env` `DATABASE_URL` now uses `sslmode=verify-full` (same behaviour as before, no `pg` SSL warning). Use the same in production URLs (Neon/Render)
- Neon cold connections take about 2 s from this machine (pool connect timeout is 10 s; the health ping limit stays 2 s)
- Local DB tests and the seed reset the Neon dev branch; re-run `npm run db:seed` any time to restore demo data
- `RUN_DB_TESTS=1` is now set locally (human, 2026-11-17). Never gate must-run tests (e.g. booking concurrency) behind anything CI skips
- Local DB: set a Neon dev `DATABASE_URL` in the root `.env`, then `RUN_DB_TESTS=1 npm test` checks `db: ok` locally
- A native Postgres already listens on port 5432 on this machine; use `5433:5432` if Docker is installed later
- Local Node is 22.11; upgrading to 22.12+ would allow unpinning jsdom (26.1 pinned for require(esm))
- `npm audit`: 5 low/moderate advisories in dev tooling only (tsup's esbuild, shadcn CLI's minimatch)
- 0.5 page not yet checked visually in a browser at 360 px (review note, Low)

---

## Session log

Newest first. Keep each entry to 3–6 lines.

<!--
### YYYY-MM-DD — Session N
- Tasks: 3.4 ✅, 3.5 🟡
- Changed: apps/api/src/modules/availability/*, apps/web/src/app/barber/hours/page.tsx
- Tests: 12 new, all passing
- Notes: time-off overlap check done in service, not DB
- Next: finish 3.5 services CRUD UI
-->

### 2026-12-01 — Full-app E2E testing (Playwright), screenshots and demo video
- Built `e2e/` (BUILDPLAN 11.5 + 11.3 axe spec): public, auth, booking flow (book → confirm → complete → review), barber, admin approve, chatbot (live Gemini), a11y light/dark. 58/58 pass on a production build
- Fixed: 360 px header overflow; sign-up/login with `?next=` landing on `/` (proxy race, 3 regression tests); low dark-mode contrast of red text (`--destructive-text`); barber sidebar wordmark wrapping
- Outputs: `e2e/screenshots/*.png` (23 README shots), `e2e/videos/barber-booking-walkthrough-1.5x.mp4`; scripts `npm run e2e`, `e2e:screenshots`, `e2e:showcase`, `e2e:video`
- Env gotcha: the launching shell sets `NODE_ENV=development`, which breaks `next build` (useContext null); build with `NODE_ENV=production`
- Next: add the `e2e` CI job in Phase 12; re-seed (`npm run db:seed` + `chat:index`) before demos

### 2026-12-01 — Phase 11 review
- Step: `/review-phase 11` → `phase-reviewer` on `bc2f429..ccc8de5`: **PASS WITH NOTES** (2 Medium incl. a latent-High Google account takeover, 1 Low with 3 parts). Report `docs/reviews/phase-11-review.md`
- Fixed anyway in `dd47ffb`: linking an unverified local account clears its password and revokes sessions; `AuthUser.hasPassword` + `PasswordCard`; admin refusal log with id; shared login limiter; privacy text. +1 API DB test, +1 web test file
- Re-review of `ccc8de5..dd47ffb`: **PASS WITH NOTES**, all resolved, 3 new Lows (Known issues). Spec 11 → Reviewed
- Next: `/spec-phase 12`

### 2026-11-30 — Phase 11 build
- Step: `/build-phase 11` from base `bc2f429`. Tasks: 11.8 ✅ `dbfd736` · 11.1 ✅ `7d10c53` · 11.7 ✅ `21c4229` · 11.4 ✅ `289a5be` · 11.2 ✅ `ae34b1b` · 11.6 ✅ `7f865ed` · 11.3 ✅ `c377493`; 11.5 ⏭ (human, after manual testing)
- New: migration `0009_google_sign_in` (applied to the dev DB), `PATCH /auth/me`, `GET /shops/sitemap`, Google routes, `jose` in api, route rules in `@barber/shared`; 19 known issues closed (see Known issues)
- Tests: web 588, shared 91, API 1294 + 22 rerun alone (5 overlap failures explained in spec 11 §8 note 12). Lighthouse a11y 100 on 10 pages; perf home 85, shop page 61 (local stack)
- Notes: run Prettier from the repo root only (from `apps/api` it reformatted drizzle snapshots; fixed). Port 4000 here belongs to another project
- Next: `/review-phase 11`

### 2026-11-30 — Phase 11 spec
- Step: `/spec-phase 11` → `docs/specs/phase-11-polish.md` (Status Draft). Tasks 11.1–11.6 in scope, none deferred
- Proposed additions for approval: 11.7 `/account/profile` (`PATCH /auth/me`), 11.8 ten carry-over review fixes from Phases 3–10
- Key choices to confirm: soft 404 kept, static contact page, Google sign-in behind env flag (admins refused), E2E moves the booking into the past with a guarded DB helper, dark-mode text tokens
- Next: human approves spec (optional: create a free Google OAuth client for 11.6), then `/build-phase 11`

### 2026-11-30 — Phase 10 review
- Step: `/review-phase 10` → `phase-reviewer` on `ce4be4a..07515c2`: **CHANGES REQUIRED** (1 High, 2 Medium, 4 Low). Report `docs/reviews/phase-10-review.md`
- Fixed in `a822ae7`: indexing rolls back if its KB row was deleted (High); delete while indexing → 409; re-index keeps the old chunks live and a failed re-index stays `indexed`; 44 px widget controls; unfiltered current-KB card; `chat:index` replaces like an upload; spec notes 19–21. +3 API DB tests, +2 web tests
- Re-review of `07515c2..a822ae7`: **PASS WITH NOTES**, all 7 resolved, 2 new Lows (Known issues). Spec 10 → Reviewed. **M4 reached**
- Next: `/spec-phase 11`

### 2026-11-26 — Phase 10 build
- Step: `/build-phase 10` from base `ce4be4a`. Tasks: 10.1 ✅ `54c9c03` · 10.2 ✅ `99a9572` · 10.3 ✅ `e1f2cdc` · 10.4 ✅ `6a7b104` · 10.5 ✅ `506d9ba` · 10.6 ✅ `204621f` · 10.7 ✅ `de3beb4` · 10.8 ✅ `7d94237` · 10.9 ✅ `e1d70cc`
- Changed: `lib/llm.ts` (+fake), `modules/chat/*` (ingest, indexer, queue, retriever, SSE pipeline), `modules/admin/chatbot/*`, migration `0008_chat` (applied to dev DB), seed KB from `barber-booking-qna.pdf`, scripts `chat:index` and `eval`; web chat widget, `/help`, `/admin/chatbot` (KB + chat logs tabs)
- Tests: web 460, API unit 288, shared 88 pass; full API suite at the end: 88 files passed, 2 skipped; 1142 tests passed, 3 skipped (53 min against Neon). Eval with real Gemini: **30/30, 0 invented**
- Live (Chrome + curl, real keys): streaming through the rewrite OK; threshold recalibrated 0.75 → 0.55 after exact-match questions fell back; `usePathname` Suspense fix; citation format fix. 18 deviations in spec 10 §8
- Next: `/review-phase 10`; human 360 px widget check

### 2026-11-26 — Phase 10 spec updated (human requirements)
- Models tested with the human's keys: `gemini-2.5-flash` closed to new keys, `gemini-3.8-flash` overloaded; set `LLM_MODEL=gemini-3.5-flash-lite` (free tier, answers) and new `GROQ_MODEL=openai/gpt-oss-20b` as fallback in `.env` and `.env.example`; `gemini-embedding-001` returns 768 dims
- Spec 10: Groq fallback on Gemini quota/overload, classified `LlmUnavailableError`, circuit breaker, 503 `CHAT_UNAVAILABLE` "The chatbot is down", `GET /chat/status`, widget error boundary (site never crashes); KB holds one active file and a new upload replaces the old rows and chunks after it indexes; vector store = pgvector in the same Postgres
- Created `barber-booking-qna.pdf` at the repo root (45 Q&As); seed and eval use it
- Next: human approves spec 10 (§6 Q13 replace-all), then `/build-phase 10`

### 2026-11-24 — Phase 10 spec (written early)
- Step: `/spec-phase 10` while Phase 9 is still being built (human request). Gate not met on purpose: `/build-phase 10` waits until Phase 9 is `Reviewed`, then re-checks the Phase 9 names listed in the spec header
- Wrote `docs/specs/phase-10-rag-chatbot.md` (Draft): 10.1–10.9 all in scope, none deferred. Plan: migration `0008_chat` (`chat_messages.question_id`, `top_score`, `kb_documents.show_in_help`, two indexes), `LLM_PROVIDER=fake` for dev/CI, shop indexer queue hooked into shop/service/hours/staff/rating and admin status services, `POST /jobs/reindex-shops`
- Open questions for the human (§6): KB text stored in DB instead of Cloudinary (Q2); one rewrite+filters LLM call (Q3); widget on every page except /barber and /admin (Q6); relax filters when no shop matches (Q7); keep guest chat logs in v1 (Q9); tune `CHAT_MIN_SIMILARITY` by eval (Q1)
- Human: free Google AI Studio key (`GOOGLE_API_KEY`, `LLM_MODEL`) before the real-model checks and the 10.9 eval
- Next: human reviews and approves the spec; Phase 9 build/review continues separately

### 2026-11-24 — Phase 8 review
- Step: `/review-phase 8` → `phase-reviewer` on `c0a2cee..599ef04`: **PASS WITH NOTES**, no Critical/High/Medium; 3 Low (under Known issues). Report `docs/reviews/phase-08-review.md`
- Tests: lint, typecheck clean; web 392, shared 88; API 755 passed in the build's full run, with 4 failures caused by the reviewer's overlapping run on the same DB (seed test truncates tables); those files pass alone (17/17), and the reviewer's own failing files passed alone (21/21)
- Spec 8 → Reviewed. No fixes needed
- Next: approve the Phase 9 spec (renumber its migration to `0007`), then `/build-phase 9`

### 2026-11-24 — Phase 8 build
- Step: `/build-phase 8` from base `c0a2cee`. Tasks: 8.1 ✅ `0179dd1` · 2.6 ✅ `0667e9c` · 8.2 ✅ `3d908b8` · 8.3 ✅ `c7c2563` · 8.4 ✅ `85ace5a` (+ `7e84b91` lint fix)
- Changed: `lib/email.ts`, `modules/notifications/*` (notifier, templates, bell API), `modules/jobs/*`, `middleware/cronSecret.ts`, auth verify routes, migrations 0005 + 0006 (applied to dev DB), `.github/workflows/cron.yml`; web bell, verify page and banner, popover
- Tests: lint and typecheck clean; shared 88, web 392; full API run was still in progress at this commit (result in the Phase 8 review entry). New: env, email, templates, notifier (emails + bell rows), notifications API, jobs, cronSecret, verify-email, bookings events wiring, bell/banner/verify-view UI
- Deviations in spec 8 §8 (12 notes): change-me placeholder in dev, shared `formatPrice`, admin cancels notify both, `.db.test.ts` names, real reminder column names, mixed 2.6 commit
- Next: `/review-phase 8`

### 2026-11-24 — Phase 9 review
- Step: `/review-phase 9` (quick) → `phase-reviewer` on `3caa238..79a285a`: **PASS WITH NOTES**, no Critical/High. Report `docs/reviews/phase-09-review.md`
- Notes: 1 Medium (retired category blocks service edits), 2 Low (5 stats queries vs 4; remote DB timeouts in test `beforeAll`), under Known issues
- Spec 9 → Reviewed. **M3 reached.** Next: `/spec-phase 10`

### 2026-11-24 — Phase 9 build
- Step: `/build-phase 9` from base `3caa238`; commits `1aa0680` (9.1) … `1bb8e1c` (9.8) plus `bf941e7` (chart lint fix). All 8 tasks ✅
- Changed: `apps/api/src/modules/admin/*` (audit, shops, users, moderation, stats, bookings, catalog, logs), `modules/cities`, `ShopEvents` + notifier (suspend/reactivate), migration `0007_admin` (applied to dev DB), seed cities; web `/admin` pages and `components/admin/*`, `recharts` via shadcn chart
- Tests: full suite green: api 960 passed / 3 skipped, web 430, shared 88; lint and typecheck clean. New: roles test over all 22 admin routes, audit coverage over all 15 actions
- Deviations in spec 9 §8 (one chart series, file names, inline controllers in small routers, Phase 4/7 tests adjusted)
- Next: `/review-phase 9`

### 2026-11-24 — Phase 9 spec (written early)
- Step: `/spec-phase 9` while Phase 8 is still being built (human request). Gate not met on purpose: `/build-phase 9` waits until Phase 8 is `Reviewed`
- Wrote `docs/specs/phase-09-admin.md` (Draft): 9.1–9.8 all in scope, none deferred. Plan: migration `0006_admin` (`cities` table, `reviews.moderated_at`, `bookings(starts_at)` and `admin_logs` target indexes), `recharts` via shadcn chart
- Open questions for the human (§6 Q1–Q4): cities table with free-text barber city; add `ShopEvents.suspended/reactivated`; no auto-cancel of bookings on suspend/deactivate; no photo reports (Photos tab lists every upload)
- Next: human reviews and approves the spec; Phase 8 build/review continues separately

### 2026-11-23 — Phase 7 review notes fixed
- At the human's request, fixed the three Low findings: explicit `authorize` on the report route; reply form closes on send; `?edit=` dialog no longer reopens on close. New tests in `barber-review-card.test.tsx` and `my-reviews-list.test.tsx` (the reopen test fails on the old code)
- Ran with `TEMP`/`TMP`/`npm_config_cache` on F: because C: is full
- Next: `/build-phase 8`

### 2026-11-23 — Phase 7 review
- Step: `/review-phase 7` → `phase-reviewer` on `94e6f96..5648fa6`: **PASS WITH NOTES**, no Critical/High/Medium. Report `docs/reviews/phase-07-review.md`
- Notes (Low, under Known issues): explicit `authorize` on the report route; reply form open beside the optimistic reply; `?edit=` dialog flicker on close
- Open: live Chrome check (spec 7 §7), human will do it later
- Spec 7 → Reviewed. Next: `/build-phase 8` (spec already Approved)

### 2026-11-23 — Phase 8 spec (written early)
- Step: `/spec-phase 8` at the human's request while Phase 7 is Implemented but not Reviewed. Spec `docs/specs/phase-08-notifications.md`, Status Draft. Build still waits for the Phase 7 review
- Scope: 8.1 email service (console/resend via fetch/smtp via nodemailer) · 8.2 booking + shop emails through a background notifier (shop emails wired by 9.2) · 8.3 notifications API + bell · 8.4 `POST /jobs/reminders` (claim-then-send, `node-cron` locally, `cron.yml`) · 2.6 email verification picked up from Phase 2
- Open questions for the human: spec 8 §6 Q1, Q3, Q4, Q5, Q7
- Approved the same day: "spec approved", §6 answers as proposed (Decisions log)
- Next: `/review-phase 7`, then `/build-phase 8`

### 2026-11-23 — Phase 7 build
- Step: `/build-phase 7` from base `94e6f96`. Spec approved after the §6 Q12 re-check (Phase 6 review fixes changed no reused contract)
- Tasks: 7.1 ✅ `ac94bda` (create + rating aggregate, also the 7.2 API) · 7.2 ✅ `726f5c1` (review dialog, My reviews, seed) · 7.3 ✅ `5d9f178` (barber list, reply, page) · 7.4 ✅ `c9aead5` (report route and dialogs)
- Tests: lint and typecheck clean; API 57 files / 676 tests pass on the real DB (one photos test timed out on Neon, passed on re-run 16/16); web 69 files / 367; shared 10 / 87. New: 7 API test files (create, rating, my reviews, roles over all 8 routes, barber, report, rules), shared schema tests, 10 web test files
- Deviations in spec 7 §8: malformed ids 400 (as other logged-in routes); "Edit review" on a booking links to My reviews; live Chrome check not run (C: drive full)
- Next: `/review-phase 7`

### 2026-11-23 — Phase 6 review
- Step: `/review-phase 6` → `phase-reviewer` on `3927bc2..5c83189`: CHANGES REQUIRED (1 High: missing route-level 400 tests; 2 Low). Report `docs/reviews/phase-06-review.md`
- Fixes `4799db9`: 400 tests for malformed ids, walk-in bodies and calendar queries; rollback restores only the failed booking; query-count note corrected
- Re-review on `5c83189..4799db9`: **PASS WITH NOTES** (one Low left: double shop lookup). Spec 6 → Reviewed; M2 ✅
- A concurrent session drafted the Phase 7 spec meanwhile; its files were kept out of the fix commit, and its MEMORY edits are kept
- Next: human approves the Phase 7 spec, then `/build-phase 7`

### 2026-11-23 — Phase 7 spec (parallel to the Phase 6 review)
- Step: `/spec-phase 7` → `docs/specs/phase-07-reviews.md`, Status Draft. Gate waived for the spec only (human: write it while Phase 6 waits for review); `/build-phase 7` waits for Phase 6 Reviewed
- Scope: 7.1–7.4 all in scope, none deferred. No migration (reviews, review_reports, rating columns exist since Phase 1). New `modules/reviews`, `recalcShopRating` under a shop row lock, 7 new error codes, `ReviewEvents` no-op hook for Phase 8, `review`/`canReview` on `BookingSummary`
- 7.4 *Done when* (admin queue) is checked in 9.4; Phase 7 tests the moderation query
- Human answered §6: comment optional, no time limit after the visit, editing keeps the barber reply, reply editable but not deletable, 7.4 ticked now with its queue check in 9.4. Q12 (Phase 6 contract re-check) waits for the Phase 6 review
- Open questions for the human: §6 Q1 comment optional, Q3 no review time limit, Q5 edit keeps the reply, Q6 reply editable not deletable, Q9 7.4 tick, Q12 re-check after Phase 6 review
- Next: human approves spec 7; `/review-phase 6`

### 2026-11-23 — Phase 6 build
- Step: `/build-phase 6` → 6.1–6.5 built (base `3927bc2`): `4124507` 6.1, `a66644e` 6.4, `377e0de` 6.2, `3e828b3` + `5c12033` 6.3, `7ab3fa3` 6.5, `829421d` seed + ARCHITECTURE §8, `7565536` live-check fixes; spec 6 → Implemented
- API: `modules/barber-bookings` (list with filters + customer search, day/week calendar, confirm/complete/no-show/cancel with guarded updates, walk-ins, dashboard), `BOOKING_NOT_STARTED`, `BookingEvents.confirmed`. Web: `/barber/calendar`, `/barber/bookings`, real `/barber` dashboard, walk-in dialog, optimistic actions
- Final run green: lint, typecheck, tests api 574 (+2 opt-in skipped), web 334, shared 75. Fixed a latent hours-subquery bug (unqualified shop id) and a Monday-only Phase 4 test
- Live check in Chrome as `barber@demo.com` (walk-in from a calendar cell blocks the public slot, optimistic cancel, search, dashboard numbers, dark mode); dev DB not re-seeded
- Next: `/review-phase 6`

###  — Session 17
- Step: `/review-phase 5` → `phase-reviewer` on `428f3cb..bd12e95`: **PASS WITH NOTES** (2 Medium, 4 Low, no Critical/High). Report `docs/reviews/phase-05-review.md`
- Checks (reviewer, full suite): lint, typecheck, tests green (api 476 + 2 opt-in perf skipped, web 265, shared 69)
- Fixed anyway in `31020b5`: reschedule customer lock (parallel test), started active bookings count as past in the UI (`isUpcoming`), same-time reschedule no-op, date strip reduced motion + 44 px chevrons, ownership note in spec §8
- Re-review on `bd12e95..31020b5`: PASS WITH NOTES, all fixed except the 5.1 tracker tick (fixed here). Spec 5 → Reviewed. No findings left open
- Next: human approves the Phase 6 spec, then `/build-phase 6`

### 2026-11-19 — Session 16
- Step: `/build-phase 5` → built 5.1–5.7, one commit each (base `428f3cb`): `8d2281c`, `13fc579`, `e861aa3`, `4b92407`, `936f9ba`, `d76f69e`, `a556c91`, plus `6e95b22` (live-check fixes). Spec 5 → Implemented
- API: pure slot engine (46 unit tests), public `GET /shops/:id/slots` (2 round trips), `POST /bookings` (customer lock, limits, savepoint per free staff, 23P01 → 409), my bookings, cancel, reschedule, reschedule slots; table-driven 401/403 tests on every `/bookings*` route. Concurrency test passes in normal `npm test` (3/3 local runs)
- Web: `/book/[shopSlug]` four-step flow with URL state, `/book/success/[id]` with hand-built `.ics` and directions, `/account/bookings` (+ `[id]`), cancel and reschedule dialogs, Book again
- Checks: lint + typecheck green at HEAD; last full suite green before 5.6 (api 447, web 254, shared 69), 5.6–5.7 tests green in targeted runs (api +29, web +14). The final full run is the phase-reviewer's. No new env vars, deps or migrations
- Live check in Chrome: booking, `.ics` content, reschedule, cancel, 409 refresh, overlap alert, next available, 360/768/1024/1280 px, dark mode; fixed overflow and dark-mode slot contrast. Deviations in spec 5 §8
- Next: `/review-phase 5`

### 2026-11-19 — Phase 6 spec (parallel to the Phase 5 build)
- Step: `/spec-phase 6` → `docs/specs/phase-06-barber-bookings.md`, Status **Draft**. Gate waived for the spec only (human: "build will not start until phase 5 is done with review")
- Scope: 6.1–6.5 all in scope, none deferred. New `modules/barber-bookings`, one new error code `BOOKING_NOT_STARTED`, `BookingEvents.confirmed`, no migration, no new env vars or dependencies (custom CSS calendar, shadcn Table)
- Open questions for the human: §6 Q1–4, 7, 8, 10, 14 (customer contact shown to barber, action time rules, past pending, walk-in rules, no undo, week count, re-check after Phase 5 review, live checks)
- Next: Phase 5 build and review continue; then the human approves the Phase 6 spec and runs `/build-phase 6`

### 2026-11-19 — Session 15
- Step: `/review-phase 4` → `phase-reviewer` on `2d11ffd..610fe59`: **PASS WITH NOTES** (3 Medium, 4 Low, no Critical/High). Report `docs/reviews/phase-04-review.md`. No fixes needed; spec 4 → Reviewed
- Checks (reviewer): lint, typecheck, tests green (api 368 + 1 opt-in skipped, web 218, shared 64)
- Medium/Low findings moved to Known issues (retry() on error pages, soft 404 → 11.2, mobile LCP → 11.3)
- Next: human approves the Phase 5 spec (already Draft), then `/build-phase 5`

### 2026-11-18 — Session 14
- Step: `/build-phase 4` → built 4.1–4.7, one commit each (base `2d11ffd`), plus `f274ea0` (image loading) and `82cc241` (header at 360 px); spec 4 → Implemented
- API: public search (trigram, filters, sorts, Haversine radius), cities, profile, reviews list, favourites (200 cap). Web: home, `/shops` (URL state, filter sheet, chips, pagination, map view, near me), `/shops/[slug]`, `/account/favourites`, `/book/[shopSlug]` placeholder
- Final run green: lint, typecheck, tests api 368 (+1 opt-in perf test, passed with `PERF=1`), web 218, shared 64. `next build` passes without the API
- Lighthouse (Claude, headless Chrome, production build): home 85/99 mobile/desktop perf; shop 73/96; results 71/93; accessibility 100 everywhere. Mobile shop page below 80 (Known issues)
- Concurrent session wrote the Phase 5 spec meanwhile; its MEMORY edits are kept
- Next: `/review-phase 4`

### 2026-11-18 — Session 13
- Step: `/spec-phase 5` → wrote `docs/specs/phase-05-booking.md` (Status Draft) before the Phase 4 review (human decision; the gate is waived for the spec only, the build still waits for Phase 4 Reviewed)
- Scope: 5.1–5.7 all in scope, none deferred. No migration, no new env vars or deps (custom date strip, hand-built `.ics`). Adds `PublicShop.bookingRules`, `GET /bookings/:id/slots` for reschedule, a no-op `BookingEvents` hook for 8.2, and 7 error codes
- Pipeline table: Phase 4 Build set to ✅ (tasks 4.1–4.7 were already ticked; human confirmed the build is complete)
- Open questions for the human: §6 Q1 date strip vs react-day-picker, Q3 reschedule returns to pending at manual-confirm shops, Q4 limits (10 upcoming, 20 changes/min), Q5 no overlapping bookings per customer, Q9 re-check after Phase 4 review, Q10 who runs live checks
- Next: `/review-phase 4` → human approves spec 5 → `/build-phase 5`

### 2026-11-18 — Session 12
- Phase 3 review confirmed (PASS WITH NOTES, no code changes). Spec 4 updated: §6 Q1 resolved, table-driven role test for all favourites routes, filter panel's non-RHF choice stated
- Step: `/spec-phase 4` → wrote `docs/specs/phase-04-public-browsing.md` (Status Draft), while the Phase 3 review runs in a separate session (human decision)
- Scope: 4.1–4.7 all in scope, none deferred. Adds read-only `GET /shops/:id/reviews`, `GET /shops/cities`, a `/book/[shopSlug]` placeholder, and error code `FAVOURITE_LIMIT`. No migration, no new env vars or deps
- Open questions for the human: §6 Q1 (approve after the Phase 3 review), Q3 (hide shops of deactivated owners), Q4 (public pages up to a few minutes stale), Q6 (reviews list now), Q10 (who runs Lighthouse)
- Next: Phase 3 review passes → human approves spec 4 → `/build-phase 4`

### 2026-11-18 — Session 11
- Live run with the human (local dev, real Cloudinary + Neon): registered a barber, finished the wizard, uploaded logo/cover/gallery/staff photo to Cloudinary, deleted a barber (photo removed from Cloudinary), saved hours and time off, checked pages at 1440 px and 360 px. Nominatim answers 403 to Node from this machine (manual pin fallback worked)
- Step: `/review-phase 3` → `phase-reviewer` verdict PASS WITH NOTES (4 Medium, 4 Low, no Critical/High). Report `docs/reviews/phase-03-review.md` with a live-run section. No fixes needed; spec 3 → Reviewed. M1 ticked
- Test barber account for local checks: email `test+live-132179@example.com` (password in the session scratchpad only, not committed)
- Next: `/spec-phase 4`; decide on the geocoder

### 2026-11-18 — Session 10
- Step: `/review-phase 2` → re-review of `ba24bcf..34cdfd3` by `phase-reviewer`: **PASS WITH NOTES**. Spec Status Reviewed
- Checks: lint, typecheck, `npm test` green (api 151, web 78, shared 34)
- Medium reuse-interval finding fixed with DB tests; `updated_at` dispute upheld; 3 Low notes moved to Known issues
- Next: human approves the Phase 3 spec, then `/build-phase 3`

### 2026-11-18 — Session 10
- Step: `/build-phase 3` → built tasks 3.1–3.9, one commit each (base `70d8556`), spec 3 → Implemented
- API: shops (create/get/patch/submit, slug, ownership helpers), `submitted_at` migration 0004, Cloudinary image store + signed uploads, Nominatim proxy (1 req/s queue, 24 h cache), hours + time off, services + categories, staff, photos (10-photo limit under lock), `POST /auth/change-password`
- Web: `<ImageUploader>`, `<LocationPicker>` (Leaflet + coordinate inputs), six-step `/barber/onboarding` wizard, sidebar layout with status banner, `/barber/shop`, `/services`, `/staff`, `/hours`, `/settings`
- Cross-phase fix: refresh reuse detection limited to rotated tokens (ARCHITECTURE §6); found by the change-password test
- Final run green: lint, typecheck, tests api 292 (33 files, real DB), web 133, shared 40. New deps: cloudinary, leaflet, react-leaflet, @types/leaflet, date-fns, date-fns-tz (web)
- Human: add Cloudinary keys to `.env`; run the live checks in spec 3 §8 *Not checked*
- Next: `/review-phase 3`

### 2026-11-18 — Session 9
- Step: `/spec-phase 3` → wrote `docs/specs/phase-03-barber-shop.md` (Status Draft). Tasks 3.1–3.9 in scope, none deferred
- Gate: Phase 2 review report still says CHANGES REQUIRED (flaky Neon tests only). Full `npm test` on 34cdfd3 passed this session (api 151, web 78, shared 34). The verdict was not changed by the main session; human or `/review-phase 2` closes it
- Design: new `shops.submitted_at` (draft vs submitted), injected Cloudinary image store with server-side image check, Nominatim proxy (1 req/s, cached), 15 new error codes, `POST /auth/change-password` for /barber/settings
- Open questions for human: submitted_at column, barber-only upload signature, default hours, no re-approval on edit, change-password API, no per-staff weekly days
- Human actions: create a Cloudinary account and put its 3 keys in `.env`; set `NOMINATIM_USER_AGENT` with a contact address
- Phase 2 re-review closed by human (PASS WITH NOTES). `NOMINATIM_USER_AGENT` set in local `.env`. Human approved the Phase 3 spec (all §6 answers as proposed). Cloudinary account still pending (live checks of 3.1/3.7 wait on it)
- Next: `/build-phase 3`

### 2026-11-18 — Session 8
- Step: `/build-phase 2`. Base bd6c961. Review fixes b0f6dfa; 2.1 394bfd1, 2.2 8d6c16f, 2.3 6606de8, 2.4 e0a7072, 2.5 1e49cbe (all ✅); 2.6 ⏭ Phase 8
- Tests: api 148 (incl. real-DB auth and reset tests), web 78, shared 34; lint, typecheck, build pass. Live checks of cookies, proxy redirects, refresh and reset passed (spec §8)
- Notes: C: disk full mid-build, temp moved to F:. A second session briefly edited the same files; it stopped and its next-with-env launcher was kept. Deviations in spec §8
- Next: `/review-phase 2`

### 2026-11-17 — Session 7
- Step: `/spec-phase 2` → wrote `docs/specs/phase-02-auth.md` (Status Draft). Tasks 2.1–2.5 in scope (2.5 is P2); 2.6 ⏭ deferred to Phase 8
- Design: HMAC-hashed rotating refresh tokens with a 30 s reuse interval; Next 16 `proxy.ts` (renamed from middleware.ts) refreshes expired sessions; new env vars `BCRYPT_COST`, `TRUST_PROXY_HOPS`; JWT secrets now required, min 32 chars
- Phase 1 review notes R1 (Drizzle params in logs) and R2 (seed reply time) are the first step of 2.1
- Open questions for human: refresh inside proxy, 30 s reuse interval, admins blocked from /account /book /barber; action: replace `change-me` JWT secrets in `.env`
- Human answers: refresh in proxy yes; reuse interval left to Claude (kept 30 s); admins blocked from customer/barber areas but manage all users and approve shops in Phase 9. Claude generated local JWT secrets into `.env`
- Spec approved in chat
- Next: `/build-phase 2`

### 2026-11-17 — Session 6
- Step: `/review-phase 1` (quick, at the human's request). Reviewer: PASS WITH NOTES, no Critical/High, so no fixes and no re-review
- Notes carried to Known issues: Medium (Drizzle error params in 500 logs, fix before Phase 2 routes), Low (seed reply timestamps)
- Also: local `.env` switched to `sslmode=verify-full`. Report: `docs/reviews/phase-01-review.md`. Spec → Reviewed
- Next: `/spec-phase 2`

### 2026-11-17 — Session 5
- Step: `/build-phase 1`. Base commit ecc1ed6. Tasks 1.1–1.5 ✅ (commits 5ec3e7f, 17db3d3, 09da5b0, 7fb4d8d, 7773cb8)
- Tests: api 64 (incl. 26 real-DB tests on Neon), web 13, shared 25; lint, typecheck, build pass; `db:generate` reports no drift
- Fixed: `mapError` missed Drizzle-wrapped pg errors (23P01 → 500); now unwraps `cause`
- Notes: 21 tables, seed = 18 users, 7 shops, 71 bookings, 21 reviews; demo password Demo@12345. Deviations in spec §8
- Next: human pushes `main` (CI), then `/review-phase 1`

### 2026-11-17 — Session 4
- Step: `/spec-phase 1` → wrote `docs/specs/phase-01-database.md` (Status Draft). Tasks 1.1–1.5 in scope, none deferred
- Design: 21 tables (ARCHITECTURE's 20 + `review_reports`), shared enum tuples feed `pgEnum`s, checks/indexes in Drizzle schema, only `no_staff_overlap` as custom SQL, CI drift check
- Open questions for human: OK to wipe Neon dev DB in tests/seed + set `RUN_DB_TESTS=1`; seed images from Cloudinary public demo cloud; approve extra columns/table; confirm Phase 0 CI green
- Spec approved in chat: Neon wipe OK + `RUN_DB_TESTS=1` set; public seed images with placeholder fallback; extra columns/table approved. `cd155cd` CI run was cancelled (superseded), not failed
- Next: `/build-phase 1`

### 2026-11-17 — Session 3
- Step: `/review-phase 0` (quick). Reviewer: PASS WITH NOTES; main session added 2 High CI bugs from the failed first run
- Fixed in `cd155cd` (`fix(ci): phase 0 review fixes`), re-review PASS. Report: `docs/reviews/phase-00-review.md`
- Spec → Reviewed. Pushed `main` to GitHub (human asked)
- Next: confirm CI green, then `/spec-phase 1`

### 2026-11-17 — Session 2
- Step: `/build-phase 0`. Spec approved in chat (Node 22, Neon for now, human pushes). Base commit 912a73e
- Tasks: 0.1 ✅, 0.2 ✅, 0.3 🟡 (CI), 0.4 ✅, 0.5 ✅, 0.6 🟡 (CI). Commits ccb45aa..b452e2a
- Tests: api 19 passed + 1 DB test skipped locally (runs in CI); web 11 passed. Lint, typecheck, build pass
- Notes: Next 16.4, Express 5, Tailwind 4, Zod 4, TS 5.9, ESLint 9, shadcn v4. Deviations in spec §8
- Next: human pushes to GitHub, then `/review-phase 0`

### 2026-11-17 — Session 1
- Step: `/spec-phase 0` → wrote `docs/specs/phase-00-setup.md` (Status Draft). Tasks 0.1–0.6 in scope, none deferred
- Found: Docker not installed; folder not yet a git repo; local Node 22.11 vs ARCHITECTURE's Node 20
- Open questions for human: Node 22 vs 20, Docker install (or Neon fallback), GitHub repo + push for CI
- Next: human approves spec, then `/build-phase 0`
