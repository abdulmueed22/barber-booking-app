# Phase 01 — Database — Specification

| Field | Value |
|---|---|
| Phase | 01 — Database (BUILDPLAN Phase 1, P0) |
| Status | Implemented  <!-- Draft → Approved → Implemented → Reviewed --> |
| Milestone | — (M1 is reached at the end of Phase 3) |
| Author | Claude (phase-spec skill) |
| Created | 2026-11-17 |
| Approved | 2026-11-17 (in chat, with answers to open questions 1–3 and 9; see §6 *Answers*) |
| Base commit | ecc1ed601961674490cb94769480eac0a2670c4f <!-- filled by /build-phase before the first change --> |

## 1. Goal

The API has a complete, versioned PostgreSQL schema managed by Drizzle: extensions, all tables from ARCHITECTURE §7,
enums, foreign keys, indexes, and the database-level guarantees the product relies on (no double-booking, one review
per booking, valid ratings and ranges, HNSW vector index). `npm run db:migrate` builds the schema on an empty database
and `npm run db:seed` fills it with realistic demo data that later phases develop against. `packages/shared` exposes
the domain enums and base Zod schemas that both apps import. No HTTP routes or pages are added in this phase.

## 2. Scope

| Task | Title | Pri | Needs | In scope? |
|---|---|---|---|---|
| 1.1 | Drizzle setup, first migration creating extensions `pgcrypto`, `btree_gist`, `pg_trgm`, `vector` | P0 | 0.3, 0.4 | ✅ |
| 1.2 | Schema for all tables (ARCHITECTURE §7) with enums, FKs, indexes | P0 | 1.1 | ✅ |
| 1.3 | Constraints migration: `no_staff_overlap` exclusion, review unique + rating check, booking range check, HNSW index | P0 | 1.2 | ✅ |
| 1.4 | Seed script: admin, 6 approved shops in 2 cities, 1 pending shop, 10 customers, bookings, reviews | P0 | 1.3 | ✅ |
| 1.5 | `packages/shared`: enums (roles, booking status, shop status…) and base Zod schemas | P0 | 1.2 | ✅ |

No task is deferred. Every *Needs* is inside Phase 0 or Phase 1. Phase 0 tasks 0.3 and 0.6 are still 🟡 only because the
first green CI run has not been confirmed (see §3); that does not block writing Phase 1 code.

**Out of scope for this phase:**
- Repositories, services and routes for any table (Phases 2–10 add them module by module)
- `email_verification_tokens` (task 2.6, P3). Task 2.6 adds it in its own migration if it is built
- A `cities` table (task 9.7, P2). `shops.city` is plain text for now; 9.7 decides whether to add a table (Open question 5)
- Indexing shops or KB documents into `document_chunks` (Phase 10). The seed leaves chat tables empty and never calls an LLM
- Real Cloudinary uploads (task 3.1). The seed uses public placeholder image URLs (Open question 2)
- Making `db:migrate` runnable from the built `dist/` without dev dependencies (task 12.2)

## 3. Prerequisites

- **Earlier tasks:** 0.1, 0.2, 0.4, 0.5 ✅. Tasks 0.3 and 0.6 are 🟡 until the human confirms the GitHub Actions run on
  `cd155cd` is green. **Human:** open the repo's Actions tab and confirm, so 0.3 and 0.6 can be ticked
- **Local database:** the root `.env` already points `DATABASE_URL` at a Neon dev branch (pooled host). Neon supports all
  four extensions. **Human:** set `RUN_DB_TESTS=1` in the root `.env` once `npm run db:migrate` works locally (Phase 0
  review note). DB tests and the seed **reset the dev database** on each run; that is acceptable because it only holds
  demo data (Open question 1)
- **Accounts or keys:** none. Cloudinary, Gemini and email are not needed in this phase
- **New dependencies (all free, MIT/Apache):**
  - api runtime: `drizzle-orm`, `bcrypt` (seed hashes demo passwords; Phase 2 reuses it), `date-fns`, `date-fns-tz`
    (seed computes shop-local booking times; Phase 5 reuses them)
  - api dev: `drizzle-kit`, `@types/bcrypt`
  - shared dev: `vitest` (shared package tests, task 1.5)
  - Use the latest stable versions at install time and record them in §8
- **New environment variables** (add to `.env.example` and ARCHITECTURE §13; read only by the seed script, not by `config/env.ts`):
  - `SEED_DEMO_PASSWORD`: password for every seeded account. Optional, default `Demo@12345`. Demo-only value
  - `SEED_ALLOW_RESET`: must be `1` for the seed to run when `NODE_ENV=production` (it truncates every table). Empty by default

## 4. Task specifications

### Conventions for every table (ARCHITECTURE §7)

- Primary key `id uuid primary key default gen_random_uuid()`, except the join tables `staff_services`, `favourites`,
  `booking_services` and `review_reports`, which use a composite primary key
- Every table has `created_at timestamptz not null default now()` and `updated_at timestamptz not null default now()`
  (SRS §5). `updated_at` is refreshed by Drizzle `$onUpdate(() => new Date())`, not by triggers
- Drizzle `casing: 'snake_case'` in both `drizzle.config.ts` and the client, so TypeScript keys are camelCase
  (`startsAt`) and columns are snake_case (`starts_at`). Constraint and index names are always written explicitly
- All instants are `timestamptz` (UTC). Shop-local wall-clock values (`shop_hours.opens_at`) are `time` without zone
- Money `numeric(10,2)` (PKR). Durations `integer` minutes. Ratings `smallint`
- Never hard-delete shops, bookings, reviews or users. FK `ON DELETE` rules:
  - `cascade` for owned config rows: tokens → users; photos, hours, time off, staff, services → shops;
    `staff_services` → staff/services; `booking_services` → bookings; favourites, notifications → users;
    `review_reports` → reviews/users. `document_chunks` has no FK (polymorphic `source_id`)
  - `restrict` for history: bookings → users/shops/staff, `booking_services` → services, reviews → bookings/users/shops,
    shops → owner, `admin_logs` → admin user
  - `set null` for optional links: `services.category_id`, `staff.user_id`, `kb_documents.uploaded_by`,
    `chat_messages.user_id`, `refresh_tokens.replaced_by_id`

### Task 1.1 — Drizzle setup and extensions migration

**Requirements:** BUILDPLAN 1.1 · ARCHITECTURE §3, §7 · NFR-15

**What to build:** Drizzle ORM wired to the existing `pg` Pool, drizzle-kit configuration, a migration runner, and the
first (custom SQL) migration that creates the four extensions. `npm run db:migrate` applies pending migrations.

**Files to create or change:**
- `apps/api/package.json`: add dependencies (§3) and scripts
  - `db:generate`: `drizzle-kit generate`
  - `db:migrate`: `tsx src/db/migrate.ts`
  - `db:studio`: `drizzle-kit studio` (local convenience)
  - (`db:seed` is added in 1.4)
- `apps/api/drizzle.config.ts`: `defineConfig({ dialect: 'postgresql', schema: './src/db/schema/index.ts',
  out: './src/db/migrations', casing: 'snake_case', strict: true, verbose: true, dbCredentials: { url } })`.
  It loads the root `.env` with the existing `loadDotenvFile()` helper. If importing `config/env.ts` would run full env
  validation, move the helper to `src/config/dotenv.ts` and import it from both places. Throws a clear error if
  `DATABASE_URL` is missing
- `apps/api/src/db/schema/index.ts`: barrel that re-exports every schema file (empty in 1.1)
- `apps/api/src/db/client.ts`: keep `pool` and `pingDb`; add
  `export const db = drizzle({ client: pool, schema, casing: 'snake_case' })`, `export type Db = typeof db`,
  `export type DbTx` (the transaction callback's parameter type) and `export type DbOrTx = Db | DbTx`
  (repositories in later phases accept `DbOrTx`). Remove the "Task 1.1 wraps it" comment
- `apps/api/src/db/migrate.ts`: runs `migrate(db, { migrationsFolder })` from `drizzle-orm/node-postgres/migrator`,
  with `migrationsFolder` resolved from `import.meta.url` (`./migrations`). Logs `Migrations applied` with pino,
  ends the pool, exits `0`. On error it logs the message (never the URL) and exits `1`
- `apps/api/src/db/migrations/0000_extensions.sql`: created with `drizzle-kit generate --custom --name=extensions`:
  ```sql
  CREATE EXTENSION IF NOT EXISTS pgcrypto;
  CREATE EXTENSION IF NOT EXISTS btree_gist;
  CREATE EXTENSION IF NOT EXISTS pg_trgm;
  CREATE EXTENSION IF NOT EXISTS vector;
  ```
  plus the generated `meta/_journal.json` and snapshot. Migrations are committed and never edited after commit
- `apps/api/vitest.config.ts`: two Vitest projects
  - `unit`: `src/**/*.test.ts` excluding `src/**/*.db.test.ts` (parallel, as now)
  - `db`: `src/**/*.db.test.ts` with `fileParallelism: false`, because the seed test truncates tables
  - Both keep `setupFiles: ['src/test/setup.ts']`
- `apps/api/src/test/db.ts` (test helper):
  - `export const runDbTests = process.env.RUN_DB_TESTS === '1'`
  - `withRollback(fn)`: opens a transaction, runs `fn(tx)`, then throws a private sentinel to roll back, so tests leave no rows
  - `health.db.test.ts` switches to the shared `runDbTests`
- `.github/workflows/ci.yml`: the existing `npm run db:migrate` step now really migrates. Add after it a drift check,
  so a schema change without a committed migration fails CI. Remove the "No-op until task 1.1" comment:
  ```yaml
  - run: npm run db:generate -w @barber/api
  - run: git diff --exit-code -- apps/api/src/db/migrations
  ```
  Also bump `actions/checkout` and `actions/setup-node` to their current major versions that run on Node 24. The Phase 0
  run showed a warning that the v4 actions target the deprecated Node 20
- Lint: `drizzle.config.ts` and generated `meta/*.json` must pass `npm run lint`. Add `apps/api/src/db/migrations/meta`
  to `.prettierignore` if drizzle-kit's JSON formatting differs from Prettier's

**Database:** extensions only (`0000_extensions`). Drizzle records applied migrations in `drizzle.__drizzle_migrations`.

**API contract:** none.

**Business rules:**
1. Migrations run in file order. Already-applied files are skipped, so the runner is idempotent
2. The runner never prints `DATABASE_URL`
3. `db:migrate` should work with the pooled Neon URL. If Neon's pooler rejects it, the human uses the direct
   (non-`-pooler`) host for `DATABASE_URL` (Open question 1)

**Edge cases:** running `db:migrate` twice in a row is a no-op the second time; a missing `DATABASE_URL` fails with a
clear message.

**Tests:**
- DB (`src/db/extensions.db.test.ts`, gated by `runDbTests`):
  - `creates the pgcrypto, btree_gist, pg_trgm and vector extensions` (query `pg_extension`)
  - `gen_random_uuid() returns a uuid`
- CI runs `db:migrate` on an empty database before the tests, which is the real check that migrations apply cleanly

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: `npm run db:migrate` runs cleanly on an empty database (CI) and on the Neon dev branch
- [ ] Running `npm run db:migrate` a second time applies nothing and exits `0`
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass, with and without `RUN_DB_TESTS=1`

---

### Task 1.2 — Schema for all tables

**Requirements:** BUILDPLAN 1.2 · SRS §5 Data Model · ARCHITECTURE §6, §7, §8, §9, §10, §11 · FR-AUTH-01/03,
FR-SHOP-01..07, FR-SRCH-05, FR-BOOK-01..09, FR-REV-01..04, FR-NOTI-03, FR-ADM-04/07/08, FR-BOT-04/06/07

**What to build:** Drizzle table definitions for all 21 tables, Postgres enums, foreign keys and the plain b-tree
indexes, generated into migration `0001_tables` with `npm run db:generate -- --name=tables`.

**Files to create or change:**
- `packages/shared/src/enums.ts`: the enum value tuples (`as const`) listed under *Enums* below. They are created here
  because the `pgEnum` definitions import them, so the DB and the Zod schemas share one source of truth. Task 1.5 adds
  Zod schemas, labels and types on top
- `apps/api/src/db/schema/columns.ts`: helpers `id()` (uuid pk, random default), `timestamps` (`createdAt`, `updatedAt`
  with `$onUpdate`), `money()` (`numeric(10,2)`, number mode if the installed Drizzle supports it; see Open question 6)
- `apps/api/src/db/schema/enums.ts`: the `pgEnum`s
- `apps/api/src/db/schema/users.ts`: `users`, `refresh_tokens`, `password_reset_tokens`
- `apps/api/src/db/schema/shops.ts`: `shops`, `shop_photos`, `shop_hours`, `time_off`
- `apps/api/src/db/schema/catalog.ts`: `categories`, `services`, `staff`, `staff_services`
- `apps/api/src/db/schema/bookings.ts`: `bookings`, `booking_services`
- `apps/api/src/db/schema/reviews.ts`: `reviews`, `review_reports`
- `apps/api/src/db/schema/engagement.ts`: `favourites`, `notifications`
- `apps/api/src/db/schema/chat.ts`: `kb_documents`, `document_chunks`, `chat_messages`
- `apps/api/src/db/schema/admin.ts`: `admin_logs`
- `apps/api/src/db/schema/relations.ts`: Drizzle relations for the query API, using whichever relations API the installed
  Drizzle version provides
- `apps/api/src/db/schema/index.ts`: re-exports all of the above
- `apps/api/src/db/migrations/0001_tables.sql` (+ meta): generated, never hand-edited
- `docs/ARCHITECTURE.md` §7: list `review_reports` and point to this spec for the extra columns; log it in MEMORY.md
  *Decisions log* (Open question 3)

**Enums** (Postgres enum name and the shared tuple it imports):

| Postgres enum | Shared constant | Values |
|---|---|---|
| `user_role` | `USER_ROLES` | `customer`, `barber`, `admin` |
| `shop_status` | `SHOP_STATUSES` | `pending`, `approved`, `rejected`, `suspended` |
| `booking_status` | `BOOKING_STATUSES` | `pending`, `confirmed`, `completed`, `cancelled`, `no_show` |
| `booking_actor` | `BOOKING_ACTORS` | `customer`, `barber`, `admin`, `system` (for `bookings.cancelled_by`) |
| `kb_document_status` | `KB_DOCUMENT_STATUSES` | `processing`, `indexed`, `failed` |
| `chunk_source_type` | `CHUNK_SOURCE_TYPES` | `kb`, `shop` |
| `chat_role` | `CHAT_ROLES` | `user`, `assistant` |

Notification `type` and admin-log `action` are `varchar`, validated by shared constants in their own phases (8.3, 9.1),
so adding a value never needs an enum migration.

**Database — tables and columns.** Every table also has `created_at` and `updated_at`. *pk* means primary key.

**`users`** (FR-AUTH-01)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `name` | varchar(100) not null | |
| `email` | varchar(254) not null | stored trimmed and lowercase; unique index `users_email_unique` on `lower(email)` |
| `phone` | varchar(20) | nullable in the DB (Google sign-in later); required by the register schema in 2.1 |
| `password_hash` | text not null | never selected by default in repositories |
| `role` | `user_role` not null default `customer` | |
| `avatar_url` | text | |
| `is_active` | boolean not null default true | deactivated users cannot log in (9.3) |
| `email_verified` | boolean not null default false | (2.6) |
| `last_login_at` | timestamptz | set on login (2.1) |

Index: `users_role_idx (role)`.

**`refresh_tokens`** (ARCHITECTURE §6)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `user_id` | uuid not null → users, cascade | |
| `token_hash` | text not null, unique `refresh_tokens_token_hash_unique` | SHA-256 of the raw token |
| `expires_at` | timestamptz not null | |
| `revoked_at` | timestamptz | |
| `replaced_by_id` | uuid → refresh_tokens, set null | rotation chain; reuse of a revoked token revokes all the user's tokens (2.1) |

Index: `refresh_tokens_user_id_idx (user_id)`.

**`password_reset_tokens`** (task 2.5)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `user_id` | uuid not null → users, cascade | |
| `token_hash` | text not null, unique | |
| `expires_at` | timestamptz not null | 30 minutes |
| `used_at` | timestamptz | single use |

Index: `password_reset_tokens_user_id_idx (user_id)`.

**`shops`** (FR-SHOP-01/02/03, FR-BOOK-04/05, FR-REV-02, ARCHITECTURE §7, §10)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `owner_id` | uuid not null → users, restrict | unique `shops_owner_id_unique` (one shop per barber in v1.0) |
| `name` | varchar(120) not null | |
| `slug` | varchar(140) not null | unique `shops_slug_unique` |
| `description` | text | |
| `phone` | varchar(20) | |
| `address` | text | |
| `city` | varchar(80) | |
| `area` | varchar(80) | |
| `lat` | numeric(9,6) | nullable until the map pin is set |
| `lng` | numeric(9,6) | |
| `logo_url`, `logo_public_id` | text | Cloudinary public id is needed to delete the asset (3.7); null for seed placeholders |
| `cover_url`, `cover_public_id` | text | |
| `status` | `shop_status` not null default `pending` | |
| `reject_reason` | text | |
| `approved_at` | timestamptz | |
| `avg_rating` | numeric(3,2) not null default 0 | |
| `review_count` | integer not null default 0 | |
| `auto_confirm` | boolean not null default false | |
| `min_notice_min` | integer not null default 60 | FR-BOOK-04 (1 hour) |
| `max_days_ahead` | integer not null default 30 | FR-BOOK-04 (30 days) |
| `timezone` | varchar(64) not null default `'Asia/Karachi'` | NFR-14 |
| `indexed_at` | timestamptz | last chatbot indexing (10.3) |

Index: `shops_status_city_idx (status, city)`. The trigram index on `name` is added in 1.3.

**`shop_photos`** (FR-SHOP-03, FR-ADM-04)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `shop_id` | uuid not null → shops, cascade | |
| `url` | text not null | |
| `public_id` | text | null for seed placeholders |
| `sort_order` | integer not null default 0 | |
| `is_hidden` | boolean not null default false | admin moderation |

Index: `shop_photos_shop_sort_idx (shop_id, sort_order)`. The limit of 10 per shop is enforced in the service (3.7).

**`shop_hours`** (FR-SHOP-04)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `shop_id` | uuid not null → shops, cascade | |
| `weekday` | smallint not null | 0 = Sunday … 6 = Saturday (same as JS `getDay()`) |
| `opens_at` | time | null when closed |
| `closes_at` | time | |
| `is_closed` | boolean not null default false | |

Unique `shop_hours_shop_weekday_unique (shop_id, weekday)`. Checks are added in 1.3.

**`time_off`** (FR-SHOP-05)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `shop_id` | uuid not null → shops, cascade | |
| `staff_id` | uuid → staff, cascade | null means the whole shop is closed |
| `starts_at`, `ends_at` | timestamptz not null | |
| `reason` | varchar(200) | |

Index: `time_off_shop_starts_idx (shop_id, starts_at)`.

**`categories`** (FR-SHOP-06, FR-ADM-06)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `name` | varchar(60) not null | unique |
| `slug` | varchar(60) not null | unique; used in search filter URLs (4.4) |
| `sort_order` | integer not null default 0 | |
| `is_active` | boolean not null default true | |

**`services`** (FR-SHOP-06)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `shop_id` | uuid not null → shops, cascade | |
| `category_id` | uuid → categories, set null | optional |
| `name` | varchar(100) not null | |
| `description` | varchar(500) | optional; used in the chatbot shop document (10.3) |
| `duration_min` | integer not null | |
| `price` | numeric(10,2) not null | |
| `is_active` | boolean not null default true | |
| `sort_order` | integer not null default 0 | |

Index: `services_shop_id_idx (shop_id)`.

**`staff`** (FR-SHOP-07; ARCHITECTURE §7 "every shop has at least one staff row")

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `shop_id` | uuid not null → shops, cascade | |
| `user_id` | uuid → users, set null | set on the owner's default staff row (3.2) |
| `name` | varchar(100) not null | |
| `photo_url`, `photo_public_id` | text | |
| `is_active` | boolean not null default true | |

Index: `staff_shop_id_idx (shop_id)`.

**`staff_services`**: pk `(staff_id, service_id)`; `staff_id` → staff cascade, `service_id` → services cascade.
Index `staff_services_service_id_idx (service_id)`.

**`bookings`** (FR-BOOK-01..09, ARCHITECTURE §8, §10)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `customer_id` | uuid → users, restrict | null only for walk-ins (6.4) |
| `shop_id` | uuid not null → shops, restrict | |
| `staff_id` | uuid not null → staff, restrict | |
| `starts_at`, `ends_at` | timestamptz not null | |
| `status` | `booking_status` not null default `pending` | |
| `total_price` | numeric(10,2) not null | |
| `note` | varchar(500) | customer note |
| `cancel_reason` | varchar(500) | |
| `cancelled_by` | `booking_actor` | |
| `cancelled_at` | timestamptz | |
| `is_walk_in` | boolean not null default false | |
| `walk_in_name` | varchar(100) | optional name for a walk-in |
| `reminder_24h_sent_at`, `reminder_1h_sent_at` | timestamptz | idempotent reminders (8.4) |

Indexes: `bookings_shop_starts_idx (shop_id, starts_at)`, `bookings_customer_starts_idx (customer_id, starts_at)`.
The exclusion constraint from 1.3 also serves lookups by staff and time.

**`booking_services`** (price history): pk `(booking_id, service_id)`; `booking_id` → bookings cascade,
`service_id` → services restrict; `service_name` varchar(100) not null, `price_at_booking` numeric(10,2) not null,
`duration_at_booking` integer not null. Values are copied at booking time, so renaming or repricing a service never
changes history.

**`reviews`** (FR-REV-01..04)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `booking_id` | uuid not null → bookings, restrict | unique added in 1.3 |
| `customer_id` | uuid not null → users, restrict | |
| `shop_id` | uuid not null → shops, restrict | |
| `rating` | smallint not null | check added in 1.3 |
| `comment` | varchar(1000) | |
| `barber_reply` | varchar(1000) | one reply per review (7.3) |
| `barber_replied_at` | timestamptz | |
| `is_hidden` | boolean not null default false | |
| `report_count` | integer not null default 0 | |

Index: `reviews_shop_created_idx (shop_id, created_at)`.

**`review_reports`** (FR-REV-04; new table, Open question 3): pk `(review_id, user_id)`; `review_id` → reviews cascade,
`user_id` → users cascade; `reason` varchar(300). It stops one user from inflating `report_count`.

**`favourites`** (FR-SRCH-05): pk `(customer_id, shop_id)`; `customer_id` → users cascade, `shop_id` → shops cascade.
Index `favourites_shop_id_idx (shop_id)`.

**`notifications`** (FR-NOTI-03)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `user_id` | uuid not null → users, cascade | |
| `type` | varchar(50) not null | e.g. `booking_created`; task 8.3 owns the list |
| `title` | varchar(150) not null | |
| `body` | varchar(500) | |
| `link` | text | relative app path |
| `read_at` | timestamptz | |

Index: `notifications_user_read_created_idx (user_id, read_at, created_at)`.

**`kb_documents`** (FR-ADM-07, ARCHITECTURE §11)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `title` | varchar(200) not null | |
| `file_url` | text | Cloudinary raw file, if stored there (10.4) |
| `content` | text | extracted text, if stored in the DB (10.4) |
| `mime_type` | varchar(100) | `text/markdown`, `text/plain` or `application/pdf` |
| `status` | `kb_document_status` not null default `processing` | |
| `error` | text | failure message shown to the admin |
| `chunk_count` | integer not null default 0 | |
| `uploaded_by` | uuid → users, set null | |

**`document_chunks`** (ARCHITECTURE §11; the SRS conflict is resolved as **768** dimensions)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `source_type` | `chunk_source_type` not null | |
| `source_id` | uuid not null | `kb_documents.id` or `shops.id`; no FK because it is polymorphic |
| `chunk_index` | integer not null | order within the source |
| `content` | text not null | |
| `embedding` | vector(768) not null | HNSW index added in 1.3 |
| `metadata` | jsonb not null default `'{}'` | `{ sourceType, sourceId, title, city, area, serviceTags[], minPrice, maxPrice }` |

Index: `document_chunks_source_idx (source_type, source_id)` for delete-then-insert per source.

**`chat_messages`** (FR-BOT-06/07, FR-ADM-07)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `session_id` | uuid not null | generated by the widget |
| `user_id` | uuid → users, set null | null for guests |
| `role` | `chat_role` not null | |
| `content` | text not null | |
| `source_ids` | uuid[] not null default `'{}'` | chunk ids cited |
| `rating` | smallint | `-1` or `1` (check in 1.3), assistant rows only |
| `is_unanswered` | boolean not null default false | below-threshold fallback (ARCHITECTURE §11 step 4) |
| `latency_ms` | integer | |
| `model` | varchar(100) | |

Indexes: `chat_messages_session_created_idx (session_id, created_at)`, `chat_messages_created_idx (created_at)`.

**`admin_logs`** (FR-ADM-08)

| Column | Type | Notes |
|---|---|---|
| `id` | uuid pk | |
| `admin_id` | uuid not null → users, restrict | |
| `action` | varchar(60) not null | e.g. `shop.approve`; task 9.1 owns the list |
| `target_type` | varchar(40) not null | e.g. `shop`, `user`, `review` |
| `target_id` | uuid | |
| `details` | jsonb not null default `'{}'` | |

Indexes: `admin_logs_created_idx (created_at)`, `admin_logs_admin_id_idx (admin_id)`.

**API contract:** none.

**Business rules:**
1. Schema files contain only Drizzle definitions, no queries
2. The table list is ARCHITECTURE §7's 20 tables plus `review_reports`
3. `0001_tables.sql` is generated by drizzle-kit and committed unchanged

**Edge cases:** emails that differ only in case collide on `users_email_unique`; `vector(768)` needs `0000_extensions`
to have run first, which migration order guarantees.

**Tests:**
- DB (`src/db/schema.db.test.ts`, gated):
  - `creates all 21 application tables` (compares `information_schema.tables` in `public` with the expected list)
  - `creates the enums with the expected values` (compares `pg_enum` rows with the shared tuples)
  - `rejects a second user whose email differs only by case` (expects `23505`, inside `withRollback`)
  - `document_chunks.embedding is vector(768)` (`format_type` from `pg_attribute`)
- CI drift check: `db:generate` produces no new migration

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: the migration creates all 21 tables with the enums, FKs and indexes listed above
- [ ] `npm run db:generate` right after the commit reports no schema changes
- [ ] ARCHITECTURE §7 and MEMORY.md *Decisions log* updated for the extra table and columns
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 1.3 — Constraints, checks and special indexes

**Requirements:** BUILDPLAN 1.3 · FR-BOOK-03, FR-REV-01 · ARCHITECTURE §7, §11 · NFR-12

**What to build:** the database guarantees. Everything Drizzle can express goes in the schema files and is generated
into migration `0002_constraints`, so drizzle-kit stays in sync. The exclusion constraint, which Drizzle cannot express,
is the custom SQL migration `0003_no_staff_overlap` (Open question 4).

**Files to create or change:**
- Schema files from 1.2: add the checks, unique constraints and indexes below
- `apps/api/src/db/migrations/0002_constraints.sql`: generated with `npm run db:generate -- --name=constraints`
- `apps/api/src/db/migrations/0003_no_staff_overlap.sql`: created with `drizzle-kit generate --custom --name=no_staff_overlap`:
  ```sql
  ALTER TABLE bookings ADD CONSTRAINT no_staff_overlap
    EXCLUDE USING gist (
      staff_id WITH =,
      tstzrange(starts_at, ends_at, '[)') WITH &&
    ) WHERE (status IN ('pending', 'confirmed'));
  ```
- `apps/api/src/db/schema/bookings.ts`: a comment next to the table that names `no_staff_overlap` and its migration,
  because drizzle-kit cannot see it

**Database — constraints.** Names are exact; error mapping and tests reference them.

| Table | Name | Definition |
|---|---|---|
| bookings | `no_staff_overlap` | exclusion above (custom SQL) |
| bookings | `valid_range` | `CHECK (ends_at > starts_at)` |
| bookings | `bookings_total_price_nonneg` | `CHECK (total_price >= 0)` |
| bookings | `bookings_walk_in_customer` | `CHECK (is_walk_in OR customer_id IS NOT NULL)` |
| booking_services | `booking_services_values_valid` | `CHECK (price_at_booking >= 0 AND duration_at_booking > 0)` |
| reviews | `one_review_per_booking` | `UNIQUE (booking_id)` |
| reviews | `rating_range` | `CHECK (rating BETWEEN 1 AND 5)` |
| reviews | `reviews_report_count_nonneg` | `CHECK (report_count >= 0)` |
| services | `services_duration_range` | `CHECK (duration_min BETWEEN 5 AND 480)` |
| services | `services_price_nonneg` | `CHECK (price >= 0)` |
| shop_hours | `shop_hours_weekday_range` | `CHECK (weekday BETWEEN 0 AND 6)` |
| shop_hours | `shop_hours_open_range` | `CHECK (is_closed OR (opens_at IS NOT NULL AND closes_at IS NOT NULL AND closes_at > opens_at))` |
| time_off | `time_off_valid_range` | `CHECK (ends_at > starts_at)` |
| shops | `shops_booking_window` | `CHECK (min_notice_min >= 0 AND max_days_ahead BETWEEN 1 AND 365)` |
| shops | `shops_rating_range` | `CHECK (avg_rating BETWEEN 0 AND 5 AND review_count >= 0)` |
| shops | `shops_lat_lng_range` | `CHECK ((lat IS NULL OR lat BETWEEN -90 AND 90) AND (lng IS NULL OR lng BETWEEN -180 AND 180))` |
| chat_messages | `chat_messages_rating_values` | `CHECK (rating IS NULL OR rating IN (-1, 1))` |

**Database — indexes:**
- `shops_name_trgm_idx`: `USING gin (name gin_trgm_ops)` for search (4.1)
- `document_chunks_embedding_hnsw_idx`: `USING hnsw (embedding vector_cosine_ops)` for retrieval (10.5)

**API contract:** none. The existing error handler already maps `23P01` to 409 `SLOT_TAKEN` and `23505` to 409 `CONFLICT`.

**Business rules:**
1. Only `pending` and `confirmed` bookings block a staff member's time. `completed`, `cancelled` and `no_show` never do
2. Ranges are half-open `[start, end)`. A booking ending at 10:30 and one starting at 10:30 do not overlap
3. Overnight opening hours (closing after midnight) are not supported in v1.0, and `shop_hours_open_range` rejects them

**Edge cases:** an overlapping insert for a different staff member succeeds; cancelling one of two overlapping bookings
frees the slot; changing a cancelled booking back to `confirmed` while its slot is taken fails with `23P01`, because
the constraint also checks updates.

**Tests** (DB, `src/db/constraints.db.test.ts`, gated). Every case runs inside `withRollback`. Each expected failure
runs in a nested transaction (savepoint), so the outer transaction stays usable. A small fixture builder creates a
user, shop, staff member and service.
- `rejects two overlapping confirmed bookings for the same staff with 23P01` (asserts `code` and `constraint` = `no_staff_overlap`)
- `rejects a pending booking overlapping a confirmed one with 23P01`
- `allows back-to-back bookings that touch at the boundary`
- `allows an overlap when the existing booking is cancelled`
- `allows overlapping bookings for different staff`
- `rejects updating a cancelled booking back to confirmed when its slot is taken`
- `rejects a booking whose ends_at is not after starts_at (valid_range, 23514)`
- `rejects a second review for the same booking (one_review_per_booking, 23505)`
- `rejects ratings 0 and 6 (rating_range, 23514)`
- `rejects a closing time before the opening time on an open day (23514)`
- `creates the HNSW cosine index on document_chunks.embedding` (`pg_indexes.indexdef` contains `hnsw` and `vector_cosine_ops`)
- `creates the trigram index on shops.name`
- `mapError turns a real 23P01 from Postgres into 409 SLOT_TAKEN` (passes the caught `pg` error to `mapError`)

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: inserting two overlapping bookings fails with `23P01` (test above, run in CI)
- [ ] Every constraint and index in the tables above exists with its exact name
- [ ] `db:generate` reports no drift after the commit
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 1.4 — Seed script

**Requirements:** BUILDPLAN 1.4 · ARCHITECTURE §7, §14 · FR-AUTH-01 (admins only via seed) · NFR-14

**What to build:** `npm run db:seed` resets every application table and inserts deterministic, realistic demo data in
one transaction. Running it again gives the same counts. Later phases build and test their UI against this data.

**Files to create or change:**
- `apps/api/package.json`: script `db:seed`: `tsx src/db/seed.ts`; dependencies `bcrypt`, `date-fns`, `date-fns-tz`
- `apps/api/src/db/seed.ts`: CLI entry. It applies the production guard, reads `SEED_DEMO_PASSWORD`, calls `runSeed`,
  prints a summary of counts and the demo login emails (and the password only when it is the default), ends the pool,
  and exits `0`, or `1` on error with the message only
- `apps/api/src/db/seed/run.ts`: `runSeed(db, { now, password }): Promise<SeedCounts>`. Truncates, inserts and
  recomputes ratings, all inside `db.transaction`
- `apps/api/src/db/seed/guard.ts`: pure `assertSeedAllowed(env)` for the production guard
- `apps/api/src/db/seed/data.ts`: static data (users, shops, services, staff, hours, review comments)
- `apps/api/src/db/seed/bookings.ts`: pure `buildSeedBookings(input): SeedBooking[]`. It places bookings inside opening
  hours in the shop time zone, with no overlaps per staff member for `pending` or `confirmed`
- `apps/api/src/db/seed/images.ts`: placeholder image URLs (Open question 2)
- `.env.example`: `SEED_DEMO_PASSWORD=` and `SEED_ALLOW_RESET=` with comments

**Reset:** one `TRUNCATE` of all 21 application tables with `RESTART IDENTITY CASCADE`. The `drizzle` schema, which
holds the migration history, is never touched.

**Production guard:** if `NODE_ENV === 'production'` and `SEED_ALLOW_RESET !== '1'`, print
`Refusing to seed: this deletes all data. Set SEED_ALLOW_RESET=1 to continue.` and exit `1` before connecting.

**Seed data:**

| What | Count | Details |
|---|---|---|
| Admin | 1 | `admin@demo.com`, role `admin` |
| Barbers | 7 | `barber@demo.com` owns *Fade Studio*; `barber2@demo.com` … `barber7@demo.com` own the rest |
| Customers | 10 | `customer@demo.com`, `customer2@demo.com` … `customer10@demo.com`, with Pakistani names. `customer10` has `is_active = false` |
| Categories | 4 | Haircut, Beard, Facial, Colour (`sort_order` 1–4) |
| Approved shops | 6 | Lahore: *Fade Studio* (Gulberg), *The Gentlemen's Cut* (DHA Phase 5), *Johar Town Grooming Co.* (Johar Town). Karachi: *Clifton Classic Barbers* (Clifton), *Sharp & Co.* (DHA Phase 6), *Gulshan Grooming Lounge* (Gulshan-e-Iqbal). Realistic addresses, lat/lng inside the area, `approved_at` set, `timezone` `Asia/Karachi`. Two shops have `auto_confirm = true` |
| Pending shop | 1 | *Model Town Barbers* (Lahore), owned by `barber7@demo.com`, with hours and services, no bookings |
| Hours | 7 per shop | Mon–Sat 10:00–21:00. Sunday closed, except *Fade Studio* (12:00–20:00) and one Karachi shop |
| Services | 5–7 per shop | Across all 4 categories, 15–90 min, PKR 300–3,500 (e.g. Haircut 30 min Rs 800, Beard trim 15 min Rs 400, Skin fade 45 min Rs 1,200) |
| Staff | 2–3 per shop | The first staff row is the owner (`user_id` set) and offers every service; others offer a subset (`staff_services`). One staff member in one shop is inactive |
| Time off | 2 | One shop-wide holiday 10 days ahead (a Karachi shop) and one staff day off 3 days ahead |
| Photos | logo, cover and 3–4 gallery photos per approved shop | Placeholder URLs with `public_id` null. One photo has `is_hidden = true` for the moderation queue |
| Bookings | about 10 per approved shop (about 60) | Past 1–30 days: mostly `completed`, plus `cancelled` (with reason and `cancelled_by`) and `no_show`. Future 1–14 days: `confirmed` and `pending`. One past completed walk-in for every second shop (`customer_id` null). `customer@demo.com` has at least 2 upcoming and 3 past completed bookings, one of them not reviewed yet. *Fade Studio* has bookings today and tomorrow |
| Booking services | 1–2 per booking | Copied name, price and duration. `total_price` is their sum; `ends_at` is `starts_at` plus the summed durations |
| Reviews | about 70% of completed non-walk-in bookings | Ratings 3–5 with short comments. 2 have a `barber_reply`, 1 has `report_count = 2` with 2 `review_reports` rows, 1 is `is_hidden` |
| Ratings | per shop | After inserting reviews, `avg_rating` and `review_count` are recomputed in SQL from non-hidden reviews |
| Favourites | 3 | For `customer@demo.com` |
| Notifications | 4 | 2 unread for `barber@demo.com` (new booking, new review); 2 for `customer@demo.com`, one of them read |
| Admin logs | 6 | One `shop.approve` per approved shop, by the admin |
| KB documents, chunks, chat messages, tokens | 0 | Phase 10 indexes data; logins create tokens |

**Business rules:**
1. Deterministic: fixed data plus a seeded pseudo-random generator (a small inline `mulberry32`, no new dependency),
   so two runs on the same day produce the same rows apart from ids and timestamps
2. Booking times are built in `Asia/Karachi` wall-clock time with `date-fns-tz` (`fromZonedTime`), on 15-minute
   boundaries inside that day's opening hours, never on closed days or during time off, then stored as UTC
3. `now` is injected through `runSeed(db, { now })`, so tests can pin the clock
4. All accounts share one bcrypt hash (cost 10), computed once per run
5. Seed inserts pass through the 1.3 constraints. Any constraint error aborts the whole seed, so nothing is half-written
6. The seed never logs password hashes or `DATABASE_URL`

**Edge cases:** running the seed before migrations fails with "relation does not exist", and the script adds the hint
"run npm run db:migrate first"; running it twice gives identical counts.

**Tests:**
- Unit (`src/db/seed/bookings.test.ts`):
  - `places every booking inside the shop's opening hours in Asia/Karachi`
  - `never places a booking on a closed day or during time off`
  - `produces no overlapping pending or confirmed bookings for the same staff`
  - `starts every booking on a 15-minute boundary`
  - `puts past bookings in final statuses and future bookings in pending or confirmed`
  - `is deterministic for the same now and seed`
- Unit (`src/db/seed/guard.test.ts`): `refuses to run in production without SEED_ALLOW_RESET`, `allows production with SEED_ALLOW_RESET=1`, `allows development`
- DB (`src/db/seed.db.test.ts`, gated; it runs `runSeed` against the migrated database, so it resets it):
  - `seeds the expected counts` (1 admin, 7 barbers, 10 customers, 6 approved and 1 pending shops, 4 categories)
  - `re-running the seed resets the data to the same counts`
  - `every shop has at least one staff row and seven shop_hours rows`
  - `shops.avg_rating and review_count match their non-hidden reviews`
  - `demo users can be verified with the seed password` (`bcrypt.compare`)

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: `npm run db:seed` fills the DB, and re-running it resets it
- [ ] Counts and data match the table above, and the 1.3 constraints accept every seeded row
- [ ] The printed summary lists counts and demo emails, and no hashes or connection strings
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 1.5 — Shared enums and base Zod schemas

**Requirements:** BUILDPLAN 1.5 · ARCHITECTURE §4, §5, §12 · NFR-01 (all input validated with Zod)

**What to build:** the shared vocabulary for both apps: the enum tuples (created in 1.2), Zod enum schemas, display
labels, and reusable field schemas that Phase 2+ request schemas and React Hook Form forms compose.

**Files to create or change:**
- `packages/shared/src/enums.ts` (from 1.2): add the Zod enums `userRoleSchema`, `shopStatusSchema`,
  `bookingStatusSchema`, `bookingActorSchema`, `kbDocumentStatusSchema`, `chunkSourceTypeSchema`, `chatRoleSchema`;
  the types `UserRole`, `ShopStatus`, `BookingStatus` and so on; `ACTIVE_BOOKING_STATUSES = ['pending', 'confirmed'] as const`;
  and the label maps `BOOKING_STATUS_LABELS` (`no_show` → "No-show" …) and `SHOP_STATUS_LABELS` for badges
- `packages/shared/src/schemas/common.ts`: the field schemas below
- `packages/shared/src/schemas/pagination.ts`: `paginationQuerySchema` and the type
  `Paginated<T> = { data: T[]; meta: { page: number; limit: number; total: number } }`
- `packages/shared/src/index.ts`: export everything
- `packages/shared/package.json`: `zod` dependency, `vitest` dev dependency and a `test` script, plus a minimal
  `packages/shared/vitest.config.ts`, so the root `npm test` runs the shared tests
- `apps/web/src/lib/booking-status.ts`: `bookingStatusLabel(status)` built on the shared labels. It is the first real web
  consumer and is used by status badges in Phases 5–6

**Base Zod schemas** (Zod 4 API):

| Name | Rule |
|---|---|
| `uuidSchema` | `z.uuid()` |
| `emailSchema` | trim, lowercase, `z.email()`, max 254 |
| `passwordSchema` | 8–72 characters (bcrypt limit), at least one letter and one digit; message "Use 8–72 characters with at least one letter and one number" |
| `personNameSchema` | trim, 2–100 characters |
| `phoneSchema` | strip spaces and dashes, then `^\+?[0-9]{10,15}$`; message "Enter a valid phone number" |
| `slugSchema` | `^[a-z0-9]+(?:-[a-z0-9]+)*$`, max 140 |
| `moneySchema` | coerce to number, 0 to 99,999,999.99, at most 2 decimal places (PKR; the API sends money as JSON numbers, Open question 6) |
| `durationMinSchema` | integer 5–480, multiple of 5 |
| `ratingSchema` | integer 1–5 |
| `weekdaySchema` | integer 0–6 (0 = Sunday) |
| `timeOfDaySchema` | `HH:mm`, 00:00–23:59 |
| `isoDateSchema` | `z.iso.date()` (`YYYY-MM-DD`) |
| `isoDateTimeSchema` | `z.iso.datetime({ offset: true })` |
| `latitudeSchema`, `longitudeSchema` | coerce to number, −90..90 and −180..180 |
| `timezoneSchema` | non-empty string accepted by `Intl.DateTimeFormat`, default `Asia/Karachi` |
| `paginationQuerySchema` | `{ page: coerced int ≥ 1, default 1; limit: coerced int 1–50, default 20 }` |

**Business rules:**
1. `packages/shared` stays dependency-light: only `zod`, and no Node-only or browser-only APIs
2. Enum tuples are the single source of truth. The api's `pgEnum`s import them, and nothing redefines the values
3. These are field-level building blocks only. Each route's request schema lives with its phase

**Edge cases:** `emailSchema` turns `  Ali@Example.COM ` into `ali@example.com`; `moneySchema` accepts `"1500.50"`
(pg numeric as a string) and rejects `10.005`; `passwordSchema` rejects 73 characters.

**Tests:**
- Unit (`packages/shared/src/schemas/common.test.ts`): one `describe` per schema with valid and invalid cases, including the edge cases above
- Unit (`packages/shared/src/enums.test.ts`): `every enum value has a label`, `ACTIVE_BOOKING_STATUSES is a subset of BOOKING_STATUSES`
- Unit (`apps/api/src/db/schema/enums.test.ts`): `pg enums use the shared tuples` (compares each `pgEnum`'s `enumValues` with the shared constant)
- Unit (`apps/web/src/lib/booking-status.test.ts`): `bookingStatusLabel returns No-show for no_show`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: imported by both apps (api `pgEnum`s with a test, web `booking-status.ts` with a test), and `npm run build` passes for both
- [ ] The root `npm test` runs the shared package's tests
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

## 5. Implementation order

1. **1.1**: Drizzle, migration runner, extensions migration, Vitest projects and CI drift check. Everything else needs it
2. **1.2**: the enum tuples in `packages/shared/src/enums.ts` first, then all table schemas and `0001_tables`. The tuples
   come first because the `pgEnum`s import them; this is the only part of 1.5 pulled forward
3. **1.3**: constraints and indexes (`0002`, `0003`) with the overlap tests. It must come before the seed, so the seed
   data is checked by the constraints
4. **1.4**: the seed, which exercises every table and constraint
5. **1.5**: Zod schemas, labels, shared tests and the web consumer. BUILDPLAN allows it right after 1.2; doing it last
   keeps the schema work together. One commit per task either way

## 6. Risks and open questions

| # | Question or risk | Proposed answer | Needs human? |
|---|---|---|---|
| 1 | Local DB tests and the seed **wipe the Neon dev branch** on every run, and Neon's pooled host may not suit migrations | Accept it: the dev DB only holds seed data. Try the pooled URL; if `db:migrate` fails, switch `DATABASE_URL` to the direct (non-`-pooler`) host. A second free Neon branch for tests can come later | Yes: confirm wiping is fine, and set `RUN_DB_TESTS=1` |
| 2 | Seed images: there is no Cloudinary account yet | Use stable public images from Cloudinary's public `demo` cloud (`res.cloudinary.com/demo/...`) with `public_id` null. The build checks that each URL returns 200 and uses `null` (UI placeholder) for any that do not. Re-seed with your own Cloudinary images after 3.1 if wanted | Yes: approve, or choose "no images, placeholders only" |
| 3 | The schema adds items the SRS and ARCHITECTURE §7 do not list: table `review_reports`; columns `shops.timezone`, `indexed_at`, `approved_at`, `*_public_id`; `bookings.reminder_*_sent_at`, `cancelled_at`, `walk_in_name`; `refresh_tokens.replaced_by_id`; `staff.user_id`; `services.description`, `sort_order`; `categories.slug`, `sort_order`, `is_active`; `kb_documents.content`, `mime_type`, `error`, `chunk_count`; `document_chunks.chunk_index`; `chat_messages.is_unanswered`, `model`; `users.last_login_at`; `booking_services.service_name` | Add them now: it is cheap, avoids later migrations, and most are already implied by ARCHITECTURE §8–§11. Update ARCHITECTURE §7 and the Decisions log in task 1.2 | Yes: approve |
| 4 | ARCHITECTURE §3 and §7 say constraints live in custom SQL migrations | Put checks, uniques, the trigram index and the HNSW index in the Drizzle schema (generated, same names) so drizzle-kit never drifts. Only `no_staff_overlap` stays custom SQL. Clarify ARCHITECTURE §7 | No (flagged) |
| 5 | Task 9.7 manages "cities shown in filters", but there is no `cities` table | Defer to 9.7. `shops.city` stays text; 9.7 adds a table or derives cities from approved shops | No |
| 6 | `pg` returns `numeric` as a string | Use Drizzle's number mode for `numeric` if the installed version has it, otherwise convert in repositories. API JSON uses numbers; PKR amounts fit safely in a double | No |
| 7 | The default demo password `Demo@12345` is public | It only protects demo accounts. Production seeding (12.1) sets `SEED_DEMO_PASSWORD` | No |
| 8 | Drizzle's major version (1.0 or 0.x) changes the relations and `numeric` APIs | Use the latest stable release, and record the version and any API differences in §8 | No |
| 9 | Phase 0's green CI run is still unconfirmed (0.3 and 0.6 are 🟡) | The human confirms on GitHub. Phase 1's CI run exercises migrations anyway | Yes |

**Answers (human, 2026-11-17):**
- **Q1:** Accepted. Wiping the Neon dev branch is fine, and the human has set `RUN_DB_TESTS=1` locally
- **Q2:** Use public images for testing. If any of them cause problems, use placeholders (`null` URLs) instead
- **Q3:** Approved. Add the extra table and columns, and update ARCHITECTURE §7 and the Decisions log in task 1.2
- **Q9:** The `cd155cd` run was cancelled by the workflow's `cancel-in-progress` rule when `8df18d7` was pushed, so it
  neither passed nor failed. The `8df18d7` run (or Phase 1's first push) decides whether 0.3 and 0.6 can be ticked

## 7. Phase verification checklist

- [ ] Every in-scope task meets its acceptance criteria
- [ ] BUILDPLAN *Definition of done* holds for every task (this phase has no API routes or UI, so those items do not apply)
- [ ] `RUN_DB_TESTS=1 npm test` passes locally against the Neon dev branch, and CI is green with migrations and the drift check
- [ ] ARCHITECTURE §7 and §13 updated; MEMORY.md tracker, pipeline, decisions and session log updated
- [ ] No secrets committed. `SEED_DEMO_PASSWORD` and `SEED_ALLOW_RESET` are in `.env.example`

## 8. Implementation notes

<!-- Filled by /build-phase: deviations from this spec, with reasons. -->

**Installed versions:** drizzle-orm 0.45.4 and drizzle-kit 0.31.11 (latest stable; 1.0 is still beta), bcrypt 6, date-fns 4.4, date-fns-tz 3.2.
`numeric` columns use Drizzle's `mode: 'number'`; relations use the 0.x `relations()` API (Open questions 6 and 8).

- **1.1 — dotenv helper moved** to `src/config/dotenv.ts` (re-exported from `env.ts`), so `drizzle.config.ts` and the seed can load `.env` without running env validation
- **1.1 — pool connect timeout raised from 2 s to 10 s.** The first `db:migrate` against Neon failed: a cold TLS connection from this machine takes about 1.7–2 s. `pingDb` keeps its own 2 s limit, so the health check behaves as before
- **1.1 — `health.db.test.ts` opens one pooled connection in `beforeAll`.** It was flaky for the same reason. The test checks the endpoint, not connect latency; its assertion is unchanged
- **1.1 — CI actions bumped to `actions/checkout@v7` and `actions/setup-node@v7`** (current majors), which removes the Node 20 deprecation warning
- **1.1 — `apps/api/src/db/migrations/meta` is in `.prettierignore`.** drizzle-kit owns that JSON. Run Prettier from the repo root; running it from `apps/api` skips the root ignore file
- **1.1 — extra test helpers** in `src/test/db.ts`: `expectPgError` (runs a statement in a savepoint and returns `{ code, constraint }`) and `pgErrorOf`
- **1.2 — enum TypeScript types** (`UserRole`, `BookingStatus`…) were added to `packages/shared/src/enums.ts` together with the tuples, because the seed (1.4) needed them before 1.5
- **1.2 — FK constraint names** are drizzle-kit's defaults (e.g. `bookings_customer_id_users_id_fk`). Every constraint and index the spec names has its exact name
- **1.3 — bug fix in `mapError`.** Drizzle 0.45 wraps driver errors in `DrizzleQueryError` with the pg error as `cause`, so a real `23P01` was mapped to 500. `mapError` now looks through a short `cause` chain for the SQLSTATE code. Caught by the spec's real-DB test; a unit test for the wrapped shape was added
- **1.3 — check constraints are written with raw column names** (for example `ends_at > starts_at`, not interpolated Drizzle columns), which keeps the generated SQL exact
- **1.4 — logos are null.** Cloudinary's public demo cloud has no neutral logo images, so the UI will show initials. Covers, gallery and staff photos use demo-cloud URLs that returned 200 (image/jpeg) on 2026-11-17 (human's answer to Open question 2). Staff rows also get demo photos
- **1.4 — 71 bookings (about 12 per shop)**, slightly above "about 10": 11 planned per shop, plus walk-ins on every second shop and Fade Studio's today and tomorrow bookings
- **1.4 — pure inputs module** `src/db/seed/inputs.ts`, so unit tests run the generator on the real demo data without a database
- **1.4 — slot times are converted once per day** (opening time) and then stepped in minutes. This is exact for `Asia/Karachi` (no DST) and makes the generator about 30× faster. A unit test runs it for every week of a year at four times of day
- **1.4 — `seed.db.test.ts` seeds with the current time and the real seed password**, so the dev database stays usable for manual testing after `npm test`. The pinned-clock checks live in the unit tests
- **1.4 — seeded users have `email_verified = true`**, so task 2.6 (booking requires a verified email) will not lock out demo accounts
- **1.5 — extras:** `USER_ROLE_LABELS`, `MAX_PAGE_LIMIT`, `DEFAULT_TIMEZONE` and the `PaginationQuery` type
