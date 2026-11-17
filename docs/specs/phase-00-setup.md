# Phase 00 — Project setup — Specification

| Field | Value |
|---|---|
| Phase | 00 — Project setup (BUILDPLAN Phase 0, P0) |
| Status | Implemented  <!-- Draft → Approved → Implemented → Reviewed --> |
| Milestone | — (M1 is reached at the end of Phase 3) |
| Author | Claude (phase-spec skill) |
| Created | 2026-11-17 |
| Approved | 2026-11-17 (in chat, with answers to open questions 1–3) |
| Base commit | 912a73ebc5f7902a4de5773adc31758dbff69cb3 <!-- filled by /build-phase before the first change --> |

## 1. Goal

A developer can clone the repo, run `npm install`, `docker compose up -d` and `npm run dev`, and get an Express API
on port 4000 and a Next.js app on port 3000. The home page calls `GET /api/v1/health` through the Next.js `/api`
rewrite and shows "API ok" with database status. Lint, typecheck and tests run locally and in GitHub Actions CI.
No business features exist yet; this phase builds the foundations every later phase relies on.

## 2. Scope

| Task | Title | Pri | Needs | In scope? |
|---|---|---|---|---|
| 0.1 | Monorepo with npm workspaces (`apps/web`, `apps/api`, `packages/shared`) + root scripts | P0 | — | ✅ |
| 0.2 | TS strict, ESLint, Prettier, `.editorconfig`, `.gitignore`, `.env.example` | P0 | 0.1 | ✅ |
| 0.3 | `docker-compose.yml` with `pgvector/pgvector:pg16` | P0 | 0.1 | ✅ |
| 0.4 | Express skeleton + `GET /api/v1/health` | P0 | 0.2 | ✅ |
| 0.5 | Next.js skeleton + `/api` rewrite + home health check | P0 | 0.2 | ✅ |
| 0.6 | Vitest (both apps), Supertest (api), GitHub Actions CI | P0 | 0.4 | ✅ |

No task is deferred. All Phase 0 tasks depend only on Phase 0.

**Out of scope for this phase:**
- Drizzle ORM, schemas, migrations and seed (Phase 1, tasks 1.1–1.4). Phase 0 talks to Postgres with a plain `pg` Pool only
- Shared enums and Zod domain schemas (task 1.5). `packages/shared` only holds the API error and health types in Phase 0
- `authenticate`, `authorize`, `validate` and rate-limit middleware (Phase 2)
- The 401 → refresh → retry logic in `lib/api.ts` (task 2.4). Phase 0 leaves a documented hook point
- Next.js `middleware.ts`, navbar, footer, real home page (tasks 2.4, 2.3, 4.3). The Phase 0 home page is a temporary setup check
- Dark mode toggle UI. Dark tokens are defined now; the toggle comes in Phase 11
- Playwright E2E (11.5), README (12.5), deployment (Phase 12)

## 3. Prerequisites

- **Earlier tasks:** none. This is the first phase
- **Local tools the human must provide:**
  - **Node.js 20 or newer.** Node 22.11 and npm 11.13 are installed, which work. See Open question 1 about the pinned version
  - **Docker Desktop** (free for personal use). `docker` is **not installed** on this machine right now. Task 0.3
    and the DB-backed health test cannot pass without it, or without the fallback in Open question 2
  - **Git** 2.41 is installed. The folder is **not a git repository yet**. Task 0.1 runs `git init -b main`
- **Accounts the human must provide:**
  - **A GitHub repository** (public recommended, so Actions minutes are unlimited) with the local repo pushed to it.
    Task 0.6's *Done when* is "CI green on push", so it needs this. Claude does not create the repo or push without approval
  - No API keys are needed in Phase 0
- **New environment variables.** `.env.example` gets every variable from ARCHITECTURE §13 now, so later phases only fill values.
  Phase 0 adds one variable that §13 does not list:
  - `LOG_LEVEL` (pino level, example `info`; tests use `silent`). ARCHITECTURE §13 is updated to include it during task 0.2

## 4. Task specifications

### Task 0.1 — Monorepo with npm workspaces

**Requirements:** BUILDPLAN 0.1 · NFR-15 · ARCHITECTURE §3, §4

**What to build:** an npm-workspaces monorepo with three packages, root scripts, and minimal runnable stubs for both apps
so `npm run dev` starts them. Tasks 0.4 and 0.5 flesh the stubs out.

**Files to create or change:**
- Delete the empty leftover folders `backend/` and `frontend/` (CLAUDE.md §1)
- `git init -b main` at the repo root
- `package.json` (root):
  - `"name": "barber-booking"`, `"private": true`, `"workspaces": ["apps/*", "packages/*"]`, `"engines": { "node": ">=20" }`
  - Scripts:
    - `dev`: `concurrently -k -n api,web -c blue,magenta "npm:dev -w @barber/api" "npm:dev -w @barber/web"`
    - `build`: `npm run build --workspaces --if-present`
    - `lint`: `eslint . && prettier --check .` (wired in 0.2)
    - `typecheck`: `npm run typecheck --workspaces --if-present`
    - `test`: `npm run test --workspaces --if-present`
    - `format`: `prettier --write .`
    - `db:migrate`: `npm run db:migrate -w @barber/api --if-present` (the api script itself arrives in task 1.1)
    - `db:seed`: `npm run db:seed -w @barber/api --if-present` (the api script itself arrives in task 1.4)
  - Dev dependency: `concurrently`
- `.nvmrc` with the pinned Node major (see Open question 1)
- `apps/api/package.json`: `"name": "@barber/api"`, `"type": "module"`, `"private": true`, scripts `dev`, `build`, `start`, `typecheck`, `test` (see 0.4, 0.6)
- `apps/api/src/server.ts`: stub that starts Express on `PORT` (replaced in 0.4)
- `apps/web/`: Next.js App Router app with `src/` dir and `@/*` alias, `"name": "@barber/web"`. Generated with
  `create-next-app` (TypeScript, Tailwind, App Router, src dir, npm), then stripped of demo content
- `packages/shared/package.json`: `"name": "@barber/shared"`, `"type": "module"`, `"private": true`,
  `"exports": { ".": "./src/index.ts" }`, script `typecheck`. Source-only package with no build step
  (the api bundles it with tsup in 0.4; Next.js transpiles it in 0.5)
- `packages/shared/src/index.ts`: re-exports (contents defined in 0.4)
- `package-lock.json` committed at the root

**Database:** none. **API contract:** none.

**Business rules:**
1. Only npm is used. No pnpm, yarn or Turborepo
2. Both apps depend on `"@barber/shared": "*"` so the workspace link is proven from day one

**Edge cases:** `create-next-app` writes its own `.git`, lockfile and ESLint config inside `apps/web`. Remove the nested
`.git` and `package-lock.json`. The ESLint config is replaced in 0.2.

**Tests:** none beyond the *Done when* run. Test tooling is added in 0.6.

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: `npm install` works at the root and `npm run dev` starts both apps (api on 4000, web on 3000)
- [ ] `backend/` and `frontend/` are gone. The folder is a git repo on branch `main`
- [ ] `npm ls @barber/shared` shows it linked into both apps
- [ ] Commit `feat(repo): 0.1 monorepo with npm workspaces`

### Task 0.2 — TypeScript strict, ESLint, Prettier, editor and env files

**Requirements:** BUILDPLAN 0.2 · NFR-04, NFR-15 · ARCHITECTURE §3, §13

**What to build:** one shared TypeScript base config, one flat ESLint config for the whole repo, Prettier, and the repo hygiene files.

**Files to create or change:**
- `tsconfig.base.json`:
  `strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`, `noFallthroughCasesInSwitch: true`,
  `target: "ES2022"`, `module: "ESNext"`, `moduleResolution: "Bundler"`, `isolatedModules: true`, `esModuleInterop: true`,
  `resolveJsonModule: true`, `forceConsistentCasingInFileNames: true`, `skipLibCheck: true`, `noEmit: true`
- `apps/api/tsconfig.json`, `apps/web/tsconfig.json`, `packages/shared/tsconfig.json` extend the base.
  Web keeps the Next.js plugin, `jsx: "preserve"` and the `@/*` path
- Each workspace has the script `"typecheck": "tsc --noEmit"`
- `eslint.config.mjs` (flat config, root):
  - `@eslint/js` recommended + `typescript-eslint` recommended-type-checked for `**/*.{ts,tsx}`
  - `@next/eslint-plugin-next` (core-web-vitals) + `eslint-plugin-react-hooks` for `apps/web/**`
  - `eslint-config-prettier` last
  - Rules: `@typescript-eslint/no-explicit-any: error`; `@typescript-eslint/no-unused-vars` with `argsIgnorePattern: "^_"`;
    `no-console: error` in `apps/api/src/**` (use the logger; the one env-failure message in `config/env.ts` is allowed with an inline disable)
  - `no-restricted-imports` in `apps/web/**` forbidding `@barber/api` and any path into `apps/api`
  - Ignores: `**/node_modules`, `**/.next`, `**/dist`, `**/coverage`, `**/next-env.d.ts`
- Each app drops its own generated ESLint config. `npm run lint` runs only from the root
- `.prettierrc.json`: `{ "singleQuote": true, "semi": true, "trailingComma": "all", "printWidth": 100, "plugins": ["prettier-plugin-tailwindcss"] }`
- `.prettierignore`: `node_modules`, `.next`, `dist`, `coverage`, `package-lock.json`, `docs/*.docx`
- `.editorconfig`: UTF-8, LF, 2-space indent, final newline, trim trailing whitespace (not for `*.md`)
- `.gitattributes`: `* text=auto eol=lf` (the project is developed on Windows; this keeps Prettier's line-ending check stable)
- `.gitignore`: `node_modules/`, `.next/`, `dist/`, `coverage/`, `.env`, `.env.*`, `!.env.example`, `*.log`, `.DS_Store`,
  `playwright-report/`, `test-results/`, `*.tsbuildinfo`
- `.env.example` at the root: every variable from ARCHITECTURE §13 in the same order and grouping, plus `LOG_LEVEL=info` in the api group.
  Secrets are empty or `change-me`
- `docs/ARCHITECTURE.md` §13: add `LOG_LEVEL=info`, and log it in MEMORY.md *Decisions log*

**Env loading (decision):** one root `.env` for local dev. The api loads it with `dotenv` from the repo root path. Next.js
loads it in `next.config.mjs` with `loadEnvConfig(repoRoot)` from `@next/env`. On Vercel and Render, variables come
from each dashboard, so the file is never needed there.

**Database:** none. **API contract:** none.

**Edge cases:** Prettier must not touch the `.docx` or the lockfile. Markdown in `docs/` and `.claude/` is formatted by Prettier like
other files. If the first run reflows the existing docs, commit that as part of 0.2 so later diffs stay clean.

**Tests:** none. The checks themselves are the test.

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: `npm run lint` and `npm run typecheck` pass
- [ ] A deliberate `any` or unused variable in any workspace makes `npm run lint` fail (checked once, then reverted)
- [ ] `.env` is ignored by git. `.env.example` lists every §13 variable plus `LOG_LEVEL`
- [ ] Commit `feat(config): 0.2 typescript, eslint, prettier and env example`

### Task 0.3 — Docker Compose Postgres with pgvector

**Requirements:** BUILDPLAN 0.3 · ARCHITECTURE §3, §7

**What to build:** a local Postgres 16 using the pgvector image.

**Files to create or change:**
- `docker-compose.yml`:
  - Service `db`, image `pgvector/pgvector:pg16`, `container_name: barber-db`
  - `environment`: `POSTGRES_USER=postgres`, `POSTGRES_PASSWORD=postgres`, `POSTGRES_DB=barber`
  - `ports: ["5432:5432"]`
  - Named volume `pgdata:/var/lib/postgresql/data`
  - `healthcheck`: `pg_isready -U postgres -d barber`, interval 5 s, timeout 5 s, retries 10
  - `restart: unless-stopped`
  - Mount `./docker/initdb:/docker-entrypoint-initdb.d:ro`
- `docker/initdb/01-create-test-db.sql`: `CREATE DATABASE barber_test;` so Phase 1 has a separate test database ready.
  Phase 0 tests still use `DATABASE_URL` (see 0.6)

**Database:** databases `barber` and `barber_test` exist. Extensions are **not** created here; that is migration 1.1's job (ARCHITECTURE §7).

**Business rules:** credentials are dev-only and match `DATABASE_URL` in `.env.example`.

**Edge cases:**
- Port 5432 may be taken by a Postgres installed directly on Windows. The fix is to stop that service or map `5433:5432`
  and change `DATABASE_URL`. Document this in a comment at the top of `docker-compose.yml`
- Init scripts only run on an empty volume. `docker compose down -v` resets it

**Tests:** manual checks below. The DB-backed health test in 0.6 proves the database is reachable from the api.

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: `docker compose up -d` gives a reachable DB, and `docker compose ps` shows `healthy`
- [ ] `docker compose exec db psql -U postgres -d barber -c "select 1"` returns 1
- [ ] `docker compose exec db psql -U postgres -d barber_test -c "create extension if not exists vector"` succeeds
- [ ] Commit `feat(db): 0.3 docker compose postgres with pgvector`

### Task 0.4 — Express skeleton and health check

**Requirements:** BUILDPLAN 0.4 · NFR-01, NFR-04, NFR-15 · ARCHITECTURE §5, §13, §14

**What to build:** the Express app factory, env validation, security and logging middleware, the error model, the
central error handler, a `pg` Pool, and the health route as the first module that follows the layer rule.

**Files to create or change:**
- `apps/api/package.json`
  - Dependencies: `express` (current stable major), `helmet`, `cors`, `cookie-parser`, `pino`, `pino-http`, `zod`, `pg`, `dotenv`, `@barber/shared`
  - Dev dependencies: `tsx`, `tsup`, `typescript`, `@types/express`, `@types/cors`, `@types/cookie-parser`, `@types/pg`, `pino-pretty`
  - Scripts: `dev`: `tsx watch src/server.ts` · `build`: `tsup src/server.ts --format esm --target node20 --noExternal @barber/shared` ·
    `start`: `node dist/server.js` · `typecheck`: `tsc --noEmit`
- `apps/api/src/config/env.ts`: exports `parseEnv(source: Record<string, string | undefined>)` (pure, throws on invalid input) and a frozen
  `env` object built from `process.env`. Phase 0 validates only the vars it uses:

  | Var | Zod rule | Default |
  |---|---|---|
  | `NODE_ENV` | `enum(['development','test','production'])` | `development` |
  | `PORT` | `coerce.number().int().positive()` | `4000` |
  | `DATABASE_URL` | `string().url()` | required |
  | `CORS_ORIGIN` | `string().url()` | `http://localhost:3000` |
  | `APP_URL` | `string().url()` | `http://localhost:3000` |
  | `LOG_LEVEL` | `enum(['fatal','error','warn','info','debug','trace','silent'])` | `info` |

  On failure at startup it prints `Invalid environment variables:` and each failing key with its issue (never the value), then
  calls `process.exit(1)`. Later phases extend this schema with the vars they need. `dotenv` loads the repo-root `.env` before
  parsing; real environment variables win over the file
- `apps/api/src/lib/logger.ts`: pino instance with `level: env.LOG_LEVEL`, `pino-pretty` transport only in development,
  `redact: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]', '*.password', '*.token']`
- `apps/api/src/lib/errors.ts`: `class AppError extends Error` with constructor `(status: number, code: ErrorCode, message: string, details?: unknown)`
- `apps/api/src/middleware/requestId.ts`: uses the incoming `x-request-id` if it matches `^[\w-]{1,128}$`, else `crypto.randomUUID()`.
  Sets `req.id` and the `x-request-id` response header. `pino-http` reuses it via `genReqId`
- `apps/api/src/middleware/notFound.ts`: unmatched routes throw `AppError(404, 'NOT_FOUND', 'Route not found')`
- `apps/api/src/middleware/errorHandler.ts`, mapping in this order:

  | Error | Status | `code` | `details` |
  |---|---|---|---|
  | `AppError` | its status | its code | its details |
  | `ZodError` | 400 | `VALIDATION_ERROR` | `error.flatten()` |
  | JSON body syntax error (`type === 'entity.parse.failed'`) | 400 | `INVALID_JSON` | — |
  | Body too large (`type === 'entity.too.large'`) | 413 | `PAYLOAD_TOO_LARGE` | — |
  | Postgres `code === '23P01'` | 409 | `SLOT_TAKEN` | — |
  | Postgres `code === '23505'` | 409 | `CONFLICT` | `{ constraint }` |
  | Anything else | 500 | `INTERNAL_ERROR` | — |

  The response is always `{ "error": { "code", "message", "details"? } }`. For 500 the message is `Something went wrong`; the stack
  is logged at `error` level with the request id and never sent to the client. 4xx responses are logged at `warn` without a stack
- `apps/api/src/db/client.ts`: exports `pool = new Pool({ connectionString: env.DATABASE_URL, max: 10 })` and
  `pingDb(): Promise<void>`, which runs `select 1` with a 2 s timeout. Task 1.1 wraps this pool with Drizzle
- `apps/api/src/modules/health/`: `routes.ts`, `controller.ts`, `service.ts`. No repository; the service calls the injected `pingDb`
- `apps/api/src/app.ts`: `export function createApp(deps: AppDeps = defaultDeps): Express` where `AppDeps = { pingDb: () => Promise<void> }`.
  Middleware order: `requestId` → `pino-http` → `helmet()` → `cors({ origin: env.CORS_ORIGIN, credentials: true })` →
  `express.json({ limit: '100kb' })` → `cookieParser()` → `app.use('/api/v1', v1Router)` → `notFound` → `errorHandler`.
  `app.set('trust proxy', 1)` because Render and the Next.js rewrite sit in front. No `listen()` here, so tests import it
- `apps/api/src/server.ts`: `createApp().listen(env.PORT)` and logs `API listening on :<port>`. On `SIGTERM` or `SIGINT` it closes
  the server, then `pool.end()`, then exits 0
- `packages/shared/src/api.ts` (exported from `index.ts`):
  - `ErrorCode` string-literal union: `'VALIDATION_ERROR' | 'INVALID_JSON' | 'PAYLOAD_TOO_LARGE' | 'UNAUTHORIZED' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'SLOT_TAKEN' | 'RATE_LIMITED' | 'INTERNAL_ERROR'`.
    Later phases add codes here
  - `type ApiErrorBody = { error: { code: ErrorCode; message: string; details?: unknown } }`
  - `type HealthResponse = { status: 'ok' | 'error'; db: 'ok' | 'error' }`

**Database:** none (connection only).

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `GET /api/v1/health` | Public, no auth. No role gets 403 | none | 200 `{ "status": "ok", "db": "ok" }` | 503 `{ "status": "error", "db": "error" }` when the DB ping fails or times out |
| Any unknown `/api/v1/*` path | Public | — | — | 404 `{ "error": { "code": "NOT_FOUND", "message": "Route not found" } }` |

The health route deliberately uses the `HealthResponse` shape for both 200 and 503, not the error shape, so uptime monitors and
the Render health check read one format (ARCHITECTURE §14). It sets `Cache-Control: no-store`.

**Business rules:**
1. Layers run one way: `routes → controller → service`. The controller picks the status (200 or 503) from the service result
2. A failed DB ping is logged at `warn` with the error message only, never the connection string
3. No response ever includes a stack trace, connection string, or env value

**Edge cases:** a database that is down at startup does not crash the server; health reports 503. A malformed JSON body returns 400
`INVALID_JSON`, not 500. An `x-request-id` longer than 128 characters or with other characters is replaced, not echoed.

**Tests:** written in 0.6 once Vitest exists (listed there). 0.4 is verified by the manual checks below.

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: `GET /api/v1/health` returns `{status:'ok', db:'ok'}` with Docker Postgres running
- [ ] With Postgres stopped it returns 503 `{status:'error', db:'error'}` and the server keeps running
- [ ] Starting with `DATABASE_URL` unset exits with code 1 and names `DATABASE_URL` in the message
- [ ] Responses carry `x-request-id` and helmet headers. `x-powered-by` is absent
- [ ] Commit `feat(api): 0.4 express skeleton and health check`

### Task 0.5 — Next.js skeleton, `/api` rewrite and home health check

**Requirements:** BUILDPLAN 0.5 · NFR-04, NFR-10, NFR-11 · ARCHITECTURE §6 (same-origin trick), §12 · CLAUDE.md §5

**What to build:** the Next.js app shell with Tailwind, shadcn/ui and the project design tokens, fonts, the Query and toast
providers, the `/api` rewrite, the `lib/api.ts` fetch wrapper, and a temporary home page that shows API health.

**Files to create or change:**
- `apps/web/package.json`: Next.js current stable major (SRS asks for 14+) with the matching React.
  Dependencies: `@tanstack/react-query`, `sonner`, `lucide-react`, `clsx`, `tailwind-merge`, `class-variance-authority`, `@barber/shared`.
  Scripts: `dev`: `next dev -p 3000` · `build`: `next build` · `start`: `next start -p 3000` · `typecheck`: `tsc --noEmit`
- `apps/web/next.config.mjs`:
  - `loadEnvConfig(<repo root>)` from `@next/env`
  - `transpilePackages: ['@barber/shared']`
  - `rewrites()` returns `[{ source: '/api/:path*', destination: '<API_URL>/api/:path*' }]`, with `API_URL` defaulting to `http://localhost:4000`
  - `poweredByHeader: false`
- shadcn/ui init: `components.json` (style `new-york`, base color `stone`, CSS variables on, aliases `@/components` and `@/lib/utils`).
  Add the components `button`, `card`, `skeleton` and `sonner` into `src/components/ui/`
- `apps/web/src/app/globals.css`: Tailwind plus every token from CLAUDE.md §5:
  - `:root` light values and `.dark` values exactly as the tables list (`--background` … `--destructive`, plus custom `--brand` and `--brand-foreground`)
  - Semantic status tokens for both modes: `--success: #15803D`, `--warning: #B45309`, `--info: #1D4ED8`, `--cancelled: #78716C`,
    each with a matching `-foreground` of `#FFFFFF`. Error and `no_show` reuse `--destructive`
  - `--radius: 0.625rem`
  - Tokens exposed as Tailwind colors (`bg-brand`, `text-success`, `border-input`…) and font families `font-heading` and `font-sans`
  - A `prefers-reduced-motion: reduce` block that sets transition and animation durations to near zero
  - This is the only file in `apps/web` allowed to contain raw hex values
- `apps/web/src/app/layout.tsx` (server component): loads **Playfair Display** (600, 700) as `--font-heading` and **Inter**
  (400, 500, 600) as `--font-sans` via `next/font/google`. `<html lang="en">`, body `font-sans bg-background text-foreground antialiased`.
  Wraps children in `<Providers>`. `metadata`: title `Barber Booking`, description `Book your next haircut.`
- `apps/web/src/components/providers.tsx` (`'use client'`): `QueryClientProvider` with one `QueryClient` created in `useState`,
  defaults `staleTime: 30_000`, `retry: 1`, `refetchOnWindowFocus: false`. Renders `<Toaster richColors position="top-center" />` from sonner
- `apps/web/src/lib/api.ts`:
  - `class ApiError extends Error` with `status: number`, `code: ErrorCode | 'NETWORK_ERROR' | 'UNKNOWN_ERROR'`, `details?: unknown`
  - `apiFetch<T>(path: string, init?: RequestInit): Promise<T>`
    - `path` must start with `/api/`, otherwise it throws. In the browser the URL stays relative. On the server it is prefixed with `process.env.API_URL`
    - Always sends `credentials: 'include'` and `Accept: application/json`, plus `Content-Type: application/json` when a body is sent
    - Network failure throws `ApiError(0, 'NETWORK_ERROR', 'Could not reach the server')`
    - Non-2xx with a valid `ApiErrorBody` throws `ApiError(status, body.error.code, body.error.message, body.error.details)`
    - Non-2xx without that shape throws `ApiError(status, 'UNKNOWN_ERROR', 'Unexpected response')`
    - 204 returns `undefined`
    - A comment marks where task 2.4 adds the one-time refresh-and-retry on 401
  - Convenience helpers `api.get`, `api.post`, `api.patch`, `api.put`, `api.delete`
- `apps/web/src/lib/queries/health.ts`: `useHealth()` wraps `useQuery({ queryKey: ['health'], queryFn: () => apiFetch<HealthResponse>('/api/v1/health') })`.
  The api returns 503 with a `HealthResponse` body, so `apiFetch` throws `ApiError(503, 'UNKNOWN_ERROR', …)` and the UI shows the error state
- `apps/web/src/components/health-status.tsx` (`'use client'`): renders the states below
- `apps/web/src/app/page.tsx` (server component): renders the setup card containing `<HealthStatus />`
- `apps/web/src/app/not-found.tsx`: minimal 404 with a link home (the real version comes in 2.4)
- `apps/web/src/lib/utils.ts`: shadcn `cn()`

**Database:** none.

**API contract:** consumes `GET /api/v1/health` (defined in 0.4) through the rewrite. No new routes. No Next.js API routes.

**UI** (temporary page; task 4.3 replaces it with the real home page, but it sets the shell every page inherits):
- **Layout:** `<main>` at full viewport height with content centered. One shadcn `Card` (`rounded-xl shadow-sm`), `w-full max-w-md`,
  page padding `px-4`, so at 360 px the card spans the width with 16 px gutters. No horizontal scroll at 360, 768, 1024 or 1440 px
- **Card content:** a 3 px `bg-brand` bar above the title (the only brand color on the page). `h1` "Barber Booking" in `font-heading`
  600 at `text-3xl` (`text-2xl` below the `sm` breakpoint). Subtitle "Setup check" in `text-muted-foreground`. A `border-t border-border`
  divider, then the status row
- **Status row:** one container with `role="status"`, `aria-live="polite"` and `aria-atomic="true"`. It holds a lucide icon with
  `aria-hidden="true"` plus a full-text label, so color is never the only signal. This follows the UI UX Pro Max guidance on
  contextual live-region status: one atomic message, no competing live regions
  - **Loading:** `aria-busy="true"`, a `Skeleton` pill sized like the final label so nothing shifts, and visually hidden text "Checking API…"
  - **Success:** `CheckCircle2` in `text-success`, the text "API ok", and a second line "Database ok" in `text-muted-foreground`
  - **Error:** `XCircle` in `text-destructive` with the text "API unreachable" for a network error, or "API is up, database is down"
    for a 503. Below it, a secondary-variant `Button` "Try again" calls `refetch()`; while refetching it shows a spinning `Loader2`
    and is disabled. The button is at least 44 px tall, with `cursor-pointer`, a hover state and the `focus-visible` ring from `--ring`
- **Empty state:** not applicable, since the request always ends in success or error
- **Keyboard:** the only focusable element is "Try again". Tab reaches it, Enter and Space trigger it, and focus stays on it after the retry
- **Motion:** color and opacity transitions of 200 ms, switched off under `prefers-reduced-motion`
- **Tokens only:** no raw hex outside `globals.css`. Body text is at least 16 px with line height 1.5

**Edge cases:**
- `API_URL` unset: the rewrite falls back to `http://localhost:4000`
- The api not running: the rewrite returns a 5xx or the fetch fails, and both land in the error state
- A slow first request (Render cold start in Phase 12): the loading state stays stable without flicker

**Tests:** written in 0.6 (listed there).

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: the home page calls `/api/v1/health` through the rewrite and shows "API ok"
- [ ] The browser network tab shows the request going to `localhost:3000/api/v1/health`, never to port 4000
- [ ] Stopping the api shows the error state. Starting it again and clicking "Try again" recovers to "API ok"
- [ ] Playfair Display and Inter load. Light tokens match CLAUDE.md §5. Adding `class="dark"` to `<html>` switches to the dark tokens
- [ ] Works at 360 px with no horizontal scroll. The focus ring is visible on "Try again"
- [ ] `npm run build -w @barber/web` succeeds
- [ ] Commit `feat(web): 0.5 nextjs skeleton with api rewrite`

### Task 0.6 — Vitest, Supertest and GitHub Actions CI

**Requirements:** BUILDPLAN 0.6 · NFR-15, NFR-16 · ARCHITECTURE §15

**What to build:** test runners in both apps, the first tests for everything built in 0.4 and 0.5, and the CI workflow.

**Files to create or change:**
- `apps/api/vitest.config.ts`: `environment: 'node'`, `include: ['src/**/*.test.ts']`, `setupFiles: ['src/test/setup.ts']`
- `apps/api/src/test/setup.ts`: sets `NODE_ENV=test` and `LOG_LEVEL=silent` before `env.ts` loads
- `apps/api/package.json`: dev dependencies `vitest`, `supertest`, `@types/supertest`. Script `test`: `vitest run`
- `apps/web/vitest.config.ts`: `environment: 'jsdom'`, `@vitejs/plugin-react`, the `@/*` alias, `setupFiles: ['src/test/setup.ts']`
- `apps/web/src/test/setup.ts`: imports `@testing-library/jest-dom/vitest`
- `apps/web/package.json`: dev dependencies `vitest`, `@vitejs/plugin-react`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`,
  `@testing-library/user-event`. Script `test`: `vitest run`
- `.github/workflows/ci.yml`:
  - Triggers: `push` on all branches and `pull_request`
  - `permissions: contents: read`, and a `concurrency` group per ref with `cancel-in-progress: true`
  - One job `ci` on `ubuntu-latest` with `timeout-minutes: 15`
  - Service `postgres`: image `pgvector/pgvector:pg16`, env `POSTGRES_USER=postgres`, `POSTGRES_PASSWORD=postgres`, `POSTGRES_DB=barber`,
    port `5432:5432`, health options `--health-cmd "pg_isready -U postgres" --health-interval 5s --health-timeout 5s --health-retries 10`
  - Job env: `NODE_ENV=test`, `DATABASE_URL=postgres://postgres:postgres@localhost:5432/barber`, `CORS_ORIGIN=http://localhost:3000`,
    `APP_URL=http://localhost:3000`, `API_URL=http://localhost:4000`, `LOG_LEVEL=silent`. No real secrets
  - Steps: `actions/checkout@v4` → `actions/setup-node@v4` with `node-version-file: .nvmrc` and `cache: npm` → `npm ci` →
    `npm run db:migrate` (a no-op until task 1.1 adds the api script) → `npm run lint` → `npm run typecheck` → `npm test` → `npm run build`

**Database:** CI uses the service container. Locally, the one DB-backed test uses `DATABASE_URL` from the root `.env` (Docker Postgres).

**Tests:**
- **API, `apps/api/src/modules/health/health.test.ts`** (Supertest against `createApp({ pingDb })` with a fake):
  - `GET /api/v1/health returns 200 ok when the db ping succeeds`
  - `GET /api/v1/health returns 503 with db error when the db ping rejects`
  - `GET /api/v1/health sets Cache-Control no-store`
  - The route is public, so there is no 401 or 403 case. The 403-per-route rule starts with the first protected route in Phase 2
- **API, `apps/api/src/modules/health/health.db.test.ts`** (real Postgres through the default `createApp()`):
  - `GET /api/v1/health returns db ok against the real database`
- **API, `apps/api/src/middleware/errorHandler.test.ts`** (a test-only app with throwaway routes, then `notFound` and `errorHandler`):
  - `maps AppError to its status and code`
  - `maps ZodError to 400 VALIDATION_ERROR with details`
  - `maps malformed JSON body to 400 INVALID_JSON`
  - `maps postgres 23P01 to 409 SLOT_TAKEN`
  - `maps postgres 23505 to 409 CONFLICT`
  - `maps unknown errors to 500 INTERNAL_ERROR without leaking the message or stack`
  - `returns 404 NOT_FOUND for unknown /api/v1 routes`
- **API, `apps/api/src/middleware/requestId.test.ts`:**
  - `generates an x-request-id when none is sent`
  - `echoes a valid incoming x-request-id`
  - `replaces an invalid incoming x-request-id`
- **API, `apps/api/src/config/env.test.ts`** (calls `parseEnv(source)` so no process exit happens in tests):
  - `applies defaults for optional vars`
  - `rejects a missing DATABASE_URL and names the key`
  - `rejects an invalid LOG_LEVEL`
- **API, `apps/api/src/app.test.ts`:**
  - `sets helmet security headers and hides x-powered-by`
  - `allows CORS with credentials for CORS_ORIGIN only`
- **Web, `apps/web/src/lib/api.test.ts`** (mocked `fetch`):
  - `sends credentials include and a relative URL in the browser`
  - `rejects paths that do not start with /api/`
  - `throws ApiError with code and message from the error body`
  - `throws NETWORK_ERROR when fetch rejects`
  - `throws UNKNOWN_ERROR for a non-JSON error response`
  - `returns undefined for 204`
- **Web, `apps/web/src/components/health-status.test.tsx`** (wrapped in a fresh `QueryClientProvider` with `retry: false`):
  - `shows a busy status while loading`
  - `shows API ok and Database ok on success`
  - `shows API is up, database is down on 503 and retries on click`
  - `shows API unreachable on network error`

**Edge cases:** the DB-backed test fails with a clear message if Postgres is unreachable, so a missing container is obvious.
Tests never call the network outside localhost.

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: CI is green on push to GitHub
- [ ] `npm test` passes locally with Docker Postgres running
- [ ] A deliberately broken test makes CI fail (checked once on a throwaway branch, then deleted)
- [ ] Commit `feat(ci): 0.6 vitest, supertest and github actions ci`

## 5. Implementation order

1. **0.1** first, because every other task needs the workspace layout
2. **0.2** next, so lint and typecheck exist before more code is written and every later commit passes them
3. **0.3**, which is independent of code, and 0.4's health check needs a database to report `db: ok`
4. **0.4**, because the api must answer before the web app can show "API ok"
5. **0.5**, which depends on the health route and the shared types from 0.4
6. **0.6** last, because its tests cover 0.4 and 0.5 and CI runs the whole pipeline. Pushing to GitHub needs the human's repo

## 6. Risks and open questions

| # | Question or risk | Proposed answer | Needs human? |
|---|---|---|---|
| 1 | ARCHITECTURE §3 says Node 20 LTS, but Node 20 reached end of life in April 2026. Node 22.11 is installed locally | Move ARCHITECTURE §3, `.nvmrc`, CI and the tsup target to **Node 22 LTS**, keep `engines: >=20`, and log the decision. Render and Vercel support Node 22. If the human prefers to keep Node 20, nothing else in the spec changes | Yes |
| 2 | Docker is not installed, so 0.3 and the DB-backed test cannot run locally | Install Docker Desktop (free for personal use). Fallback: use a free Neon dev branch as `DATABASE_URL` locally, and treat 0.3 as verified in CI only | Yes |
| 3 | 0.6 needs a GitHub repo and a push, which is outward-facing | The human creates the repo and either pushes, or tells Claude the remote URL and approves the push | Yes |
| 4 | Next.js and Express majors move fast. Newer majors than the docs assume change some APIs, for example `next lint` was removed in Next 16 and Express 5 changed async error handling | Use the current stable majors, call ESLint directly instead of `next lint`, and record the exact installed versions in *Implementation notes* | No |
| 5 | One root `.env` shared by api and web, or one file per app | One root `.env` (task 0.2). It is simpler locally, and production uses dashboard variables either way | No |
| 6 | Prettier may reflow the existing docs on first run, creating a large diff | Accept it once in the 0.2 commit | No |
| 7 | Port 5432 may clash with a native Windows Postgres | Documented in `docker-compose.yml`; remap to 5433 if needed | No |

**Human answers (2026-11-17):**
1. Use the installed Node version (22). ARCHITECTURE §3, `.nvmrc`, CI and the tsup target move to Node 22
2. Use a free Neon dev database for now instead of Docker. `docker-compose.yml` is still written; 0.3 is verified in CI only
3. The human pushes to GitHub themselves

## 7. Phase verification checklist

- [ ] Every in-scope task meets its acceptance criteria
- [ ] BUILDPLAN *Definition of done* holds for every task. The one page has loading and error states and works at 360 px. The one route is public, so no 403 case applies yet
- [ ] `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass locally and in CI
- [ ] ARCHITECTURE §13 lists `LOG_LEVEL`. MEMORY.md *Decisions log* records it plus the answers to the open questions
- [ ] MEMORY.md tracker, pipeline and session log updated
- [ ] No secrets committed. `.env` is git-ignored. New env vars are in `.env.example`

## 8. Implementation notes

<!-- Filled by /build-phase: deviations from this spec, with reasons. -->

**Installed versions:** Next.js 16.4.6, React 19.3, Tailwind CSS 4.3, Express 5, Zod 4, ESLint 9, TypeScript 5.9.3, Vitest (latest at install).

- **0.1 / 0.2 — Node 22.** Per the human's answer, `.nvmrc` is `22`, the tsup target is `node22`, and ARCHITECTURE §3 now says Node 22 LTS. `engines` stays `>=20`
- **0.2 — TypeScript 5.9, not 7.** TypeScript 7 is `latest` on npm, but typescript-eslint supports only `<6.1`. ESLint is pinned to 9 because `eslint-plugin-react`/`jsx-a11y` (pulled by Next's config) do not support ESLint 10; the root config uses `@next/eslint-plugin-next` and `eslint-plugin-react-hooks` directly
- **0.2 — Markdown excluded from Prettier.** The spec said to format `docs/` once. Prettier pads every Markdown table, so each later spec or MEMORY.md edit written in compact style would fail `prettier --check`. `*.md` is in `.prettierignore`; code and config files are formatted
- **0.2 — `jsx: "react-jsx"` in the web tsconfig** (the spec said `preserve`). Next.js 16 sets and enforces `react-jsx`
- **0.2 — `apps/web/AGENTS.md` kept.** `next dev` regenerates it (Next.js agent rules); it is excluded from Prettier
- **0.3 — not run locally.** Docker is not installed (the human chose Neon). The same `pgvector/pgvector:pg16` image runs as CI's service container. A native Postgres already listens on port 5432 on this machine, so Docker will need port `5433` later
- **0.4 — `db: ok` path not verified locally.** No reachable database (the native Postgres rejects the default dev credentials). The 503 path, env failure, headers, 404 and `INVALID_JSON` were checked by hand. The real-DB test covers `db: ok` in CI
- **0.4 — `parseEnv` exported** so tests can check validation without `process.exit`. `.env` is found by walking up from the working directory (works from the repo root, `apps/api` and `apps/api/dist`)
- **0.4 — tsup options live in `apps/api/tsup.config.ts`.** The tsup CLI does not accept `--noExternal`
- **0.5 — shadcn/ui v4 (Radix base).** It uses shadcn's own `cn` package (MIT, shadcn-ui org) instead of `clsx` + `tailwind-merge`, and the Sonner component brings `next-themes`. `Providers` wraps the app in `ThemeProvider` (class strategy, light default, no system) so toasts match the light theme until the Phase 11 toggle
- **0.5 — Button defaults changed** to `h-11` (44 px touch target), `rounded-lg`, `cursor-pointer` and 200 ms color transitions per CLAUDE.md §5. Status colors (`success`, `warning`, `info`, `cancelled`) are Tailwind tokens
- **0.5 — "Try again" uses `aria-disabled`** while refetching instead of `disabled`, so keyboard focus is not dropped. On success the button unmounts and the live region announces "API ok"
- **0.5 — `cacheComponents` and `partialPrefetching`** (create-next-app 16.4 defaults) are kept. `turbopack.root` points at the repo root
- **0.5 — not checked in a real browser at 360 px.** Layout uses `w-full max-w-md` + `px-4`; the reviewer or human should confirm visually
- **0.6 — DB-backed test gated by `RUN_DB_TESTS=1`.** The spec wanted it to always run; with no local database `npm test` would always fail. CI sets the flag. With the flag set it fails loudly ("Postgres at DATABASE_URL is not reachable"). `RUN_DB_TESTS` is in `.env.example`
- **0.6 — jsdom pinned to 26.1 at the root** (plus an `overrides` entry). jsdom 27 needs `require(esm)`, which Node enables only from 22.12; the local Node is 22.11. Vitest resolved to 4.1. The web config is `vitest.config.mts` because the web package is not `type: module`
- **0.6 — extra tests** beyond the spec list: env errors never echo values, and `apiFetch` sets a JSON content type when a body is sent
- **0.6 — CI not yet run.** It needs the human's push. `npm audit` reports 5 low/moderate advisories in dev tooling only (esbuild 0.27 via tsup, affecting esbuild's dev server which is unused; minimatch via the shadcn CLI). No runtime dependency is affected
