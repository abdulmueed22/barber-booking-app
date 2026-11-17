# Phase 02 — Authentication and RBAC — Specification

| Field | Value |
|---|---|
| Phase | 02 — Authentication and RBAC (BUILDPLAN Phase 2, P0) |
| Status | Implemented  <!-- Draft → Approved → Implemented → Reviewed --> |
| Milestone | — (M1 is reached at the end of Phase 3) |
| Author | Claude (phase-spec skill) |
| Created | 2026-11-17 |
| Approved | 2026-11-17 (in chat, with answers to open questions 1–3 and 11; see §6 *Answers*) |
| Base commit | bd6c9617965e3897a4d0ab3ce640a73d637eef22 <!-- filled by /build-phase before the first change --> |

## 1. Goal

Guests can sign up as a Customer or a Barber, log in, stay logged in for 7 days through rotating refresh tokens, and
log out. All tokens live in httpOnly first-party cookies set through the Next.js `/api` rewrite. The API has
`authenticate`, `optionalAuth` and `authorize(...roles)` middleware that every later route uses, plus a login rate limit.
The web app shows a role-aware navbar, protects `/account`, `/book`, `/barber` and `/admin` with Next.js `proxy.ts`,
refreshes expired sessions without the user noticing, and offers a forgot/reset password flow.

## 2. Scope

| Task | Title | Pri | Needs | In scope? |
|---|---|---|---|---|
| 2.1 | `POST /auth/register`, `/login`, `/logout`, `/refresh`, `GET /auth/me`; bcrypt; JWT access + rotating hashed refresh tokens in httpOnly cookies | P0 | 1.5 ✅ | ✅ (starts with review fixes R1, R2) |
| 2.2 | Middleware `authenticate`, `optionalAuth`, `authorize(...roles)`; login rate limit 10/min/IP | P0 | 2.1 | ✅ |
| 2.3 | Pages `/login`, `/register` (role choice), auth hook, navbar user menu by role, logout | P0 | 2.1, 0.5 ✅ | ✅ |
| 2.4 | `proxy.ts` route protection for `/account`, `/book`, `/barber`, `/admin`; `/403` page; auto refresh on 401 in the fetch wrapper | P0 | 2.3 | ✅ |
| 2.5 | Forgot/reset password (`password_reset_tokens`, 30-min single-use link, logged by the console logger until 8.1) | P2 | 2.1 | ✅ |
| 2.6 | Email verification on sign up | P3 | 8.1 | ⏭ deferred to Phase 8 (needs the email service from 8.1) |

**Out of scope for this phase:**
- Email verification and the "verify your email" banner (2.6, Phase 8). `users.email_verified` stays `false` for new users and nothing reads it yet
- Sending real email. 2.5 logs the reset link in development and test. Task 8.1 swaps in `sendEmail`
- Ownership helpers such as `assertShopOwner` (Phases 3 and 5 add them next to the resources they protect)
- Profile editing, password change while logged in, avatar upload (`/account/profile`, later phases)
- Admin user management (9.2, 9.3). Admins will list all customers and barbers, approve barber shops, and remove profiles (human answer to Open question 3). The Phase 9 spec decides whether "remove" is a deactivation or a delete, because users own bookings and reviews that must be kept. Deactivation Deactivation must revoke refresh tokens; 9.3 reuses `revokeAllForUser` from this phase
- Google sign-in (11.6, P3)
- A job that deletes expired refresh and reset tokens (rows are tiny; Phase 8's job runner can add it)
- Real `/barber`, `/admin` and `/account` pages. This phase adds one-screen placeholders so redirects land somewhere (task 2.4)

## 3. Prerequisites

- Tasks that must be ✅: 1.5 (shared enums and Zod schemas), 0.5 (Next.js skeleton). Both are ✅
- Phase 1 review notes to fix first (MEMORY.md *Known issues*): R1 Medium (error logs leak Drizzle params) and R2 Low (seed reply timestamps). Both are part of task 2.1
- Local `.env` has two random 64-character secrets for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` (done 2026-11-17). Production uses different secrets, set in the Render and Vercel dashboards in Phase 12. Generate a new one with:
  ```bash
  node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
  ```
- No new external accounts or paid services. New npm packages, all free (MIT/ISC): `jsonwebtoken` + `@types/jsonwebtoken`, `express-rate-limit` (api); `jose`, `react-hook-form`, `@hookform/resolvers` v5 (supports Zod 4) (web). shadcn components added with the CLI: `input`, `label`, `field`, `radio-group`, `dropdown-menu`, `avatar`, `alert`, `separator`
- New or changed environment variables (update `.env.example`, `config/env.ts`, ARCHITECTURE §13 and the CI env):

| Variable | App | Purpose | Example / default |
|---|---|---|---|
| `JWT_ACCESS_SECRET` | api + web | HS256 key for access JWTs. Now **required**, min 32 chars | 48 random bytes, base64url |
| `JWT_REFRESH_SECRET` | api | HMAC-SHA256 key used to hash refresh and reset tokens before storing them. Required, min 32 chars | 48 random bytes, base64url |
| `BCRYPT_COST` | api | bcrypt cost factor, 4–15 | `12` (tests set `4`) |
| `TRUST_PROXY_HOPS` | api | Express `trust proxy` hop count, so `req.ip` is the browser's IP for rate limiting | `1` locally (Next.js rewrite). Phase 12 sets it for Vercel + Render (Open question 8) |

`src/test/setup.ts` sets test values with `??=` for both JWT secrets and `BCRYPT_COST=4`, so unit tests run without a
`.env`. CI sets the same two secrets in `.github/workflows/ci.yml` (test-only values, not real secrets).

## 4. Task specifications

### Shared contracts (built in 2.1, used by every task)

**`packages/shared/src/schemas/auth.ts`** (exported from the package index):

| Export | Definition |
|---|---|
| `REGISTER_ROLES` | `['customer', 'barber'] as const` (admins are never self-registered, FR-AUTH-01) |
| `registerSchema` | `{ role: z.enum(REGISTER_ROLES), name: personNameSchema, email: emailSchema, phone: phoneSchema, password: passwordSchema }`, `.strict()` |
| `loginSchema` | `{ email: emailSchema, password: z.string().min(1).max(72) }` (no strength rules on login) |
| `forgotPasswordSchema` | `{ email: emailSchema }` |
| `resetPasswordSchema` | `{ token: z.string().min(20).max(200), password: passwordSchema }` |
| `AuthUser` type + `authUserSchema` | `{ id: string; name: string; email: string; phone: string \| null; role: UserRole; avatarUrl: string \| null; emailVerified: boolean; createdAt: string }` |
| `AuthResponse` type | `{ user: AuthUser }` |

**New error codes** in `packages/shared/src/api.ts` `ERROR_CODES`: `INVALID_CREDENTIALS`, `ACCOUNT_DISABLED`,
`EMAIL_TAKEN`, `RESET_TOKEN_INVALID`. Missing, invalid or expired access and refresh tokens use the existing
`UNAUTHORIZED`. A wrong role uses `FORBIDDEN`. Rate limits use `RATE_LIMITED`.

**Cookies** (`apps/api/src/modules/auth/cookies.ts`):

| Cookie | Value | Max-Age | Flags |
|---|---|---|---|
| `access_token` | JWT HS256, payload `{ sub, role }`, `iss: 'barber-api'`, `aud: 'barber-web'`, `exp` 15 min | 900 s | `httpOnly`, `sameSite=lax`, `path=/`, `secure` when `NODE_ENV=production` |
| `refresh_token` | 64 random bytes, base64url | 7 days | same flags |

`setAuthCookies(res, { accessToken, refreshToken })` and `clearAuthCookies(res)` (same name, path and flags, so the
browser really deletes them). `path=/` is needed because `proxy.ts` reads both cookies on page routes.

**Token helpers** (`apps/api/src/lib/tokens.ts`):
- `signAccessToken({ id, role }): string` with `jsonwebtoken`, algorithm pinned to `HS256`
- `verifyAccessToken(token): { id, role }`: verifies with `algorithms: ['HS256']`, issuer, audience, `clockTolerance: 5`, then parses the payload with `userRoleSchema`. Throws `AppError(401, 'UNAUTHORIZED', ...)` on any failure
- `generateOpaqueToken(bytes = 64): string` from `crypto.randomBytes`, base64url
- `hashToken(token): string` = HMAC-SHA256 keyed with `JWT_REFRESH_SECRET`, hex. Used for refresh and reset tokens. Lookups are by hash

**User DTO rule:** the repository selects explicit columns (`publicUserColumns`) and never `passwordHash`. Only
`findCredentialsByEmail` returns `passwordHash`, and only the login service sees it. `toAuthUser()` maps a row to
`AuthUser` (dates as ISO strings).

---

### Task 2.1 — Auth API: register, login, logout, refresh, me

**Requirements:** BUILDPLAN 2.1 · FR-AUTH-01, FR-AUTH-02, FR-AUTH-03 · NFR-01, NFR-04 · ARCHITECTURE §5, §6

**What to build:** first the two Phase 1 review fixes, then the auth module with the five routes, shared schemas,
token helpers and cookie helpers above.

**Review fixes (do these first, own commit `fix(api): phase 1 review notes`):**
- **R1 (Medium):** `errorHandler` must not log Drizzle query params. Add `serializeError(err)` in `middleware/errorHandler.ts` that returns only `{ name, message, code, constraint, query }`. `message` is cut at the first `\nparams:`. `code` and `constraint` come from `findPgError`. `query` comes from `err.query` when it is a string. Log `{ err: serializeError(err), requestId }` on 500s. Unit test: a fake `DrizzleQueryError` with `params: ['$2b$12$secret-hash']` and message `Failed query: insert ...\nparams: $2b$12$secret-hash` produces a logged object whose `JSON.stringify` does not contain `secret-hash`, but does contain the query text and the cause code
- **R2 (Low):** in `db/seed/run.ts`, `barberRepliedAt = new Date(Math.min(createdAt + 2 h, now))`. Add or extend a seed unit test so no reply is dated after `now`

**Files to create or change:**
- `packages/shared/src/schemas/auth.ts`, `packages/shared/src/schemas/auth.test.ts`, `packages/shared/src/index.ts`, `packages/shared/src/api.ts`
- `apps/api/src/config/env.ts` (+ `env.test.ts`), `apps/api/src/test/setup.ts`, `.env.example`, `.github/workflows/ci.yml`
- `apps/api/src/lib/tokens.ts` (+ test), `apps/api/src/lib/password.ts` (`hashPassword`, `verifyPassword`, lazily computed `DUMMY_HASH` for timing)
- `apps/api/src/middleware/validate.ts` (+ test): `validate({ body?, query?, params? })`. The body result replaces `req.body`; query and params results go to `req.validated.query` / `req.validated.params` (Express 5 `req.query` is read-only). A `ZodError` goes to `next(err)` → 400 `VALIDATION_ERROR`
- `apps/api/src/types/express.d.ts`: `req.user?: { id: string; role: UserRole }`, `req.validated?: { query?: unknown; params?: unknown }`
- `apps/api/src/modules/auth/{routes,controller,service,repository,cookies}.ts`
- `apps/api/src/modules/auth/auth.db.test.ts`, `apps/api/src/modules/auth/cookies.test.ts`
- `apps/api/src/app.ts`: `app.set('trust proxy', env.TRUST_PROXY_HOPS)`, mount `authRoutes()` under `/api/v1/auth`
- `apps/api/src/middleware/errorHandler.ts` (+ test), `apps/api/src/db/seed/run.ts` (R1, R2)

**Database:** no migration. Uses `users`, `refresh_tokens` (`token_hash` unique, `revoked_at`, `replaced_by_id`) and
the `users_email_unique` index on `lower(email)` from Phase 1. Writes `users.last_login_at` on login.

**Repository functions** (`modules/auth/repository.ts`, all accept `DbOrTx`):
`insertUser`, `findCredentialsByEmail(email)`, `findPublicUserById(id)`, `touchLastLogin(id)`,
`insertRefreshToken({ userId, tokenHash, expiresAt })`, `findRefreshTokenForUpdate(tokenHash)` (`SELECT ... FOR UPDATE`),
`markRotated(id, replacedById)`, `revokeToken(id)`, `revokeAllForUser(userId)` (sets `revoked_at = now()` where it is null).

**API contract:** base path `/api/v1/auth`. All responses set `Cache-Control: no-store`.

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `POST /register` | Public (guest). Rate limit 10/min/IP | `registerSchema` | 201 `{ user: AuthUser }` + both cookies | 400 `VALIDATION_ERROR` (incl. `role: 'admin'`), 409 `EMAIL_TAKEN`, 429 `RATE_LIMITED` |
| `POST /login` | Public. Rate limit 10/min/IP | `loginSchema` | 200 `{ user: AuthUser }` + both cookies | 400 `VALIDATION_ERROR`, 401 `INVALID_CREDENTIALS`, 403 `ACCOUNT_DISABLED`, 429 `RATE_LIMITED` |
| `POST /refresh` | Public; needs `refresh_token` cookie | none | 200 `{ user: AuthUser }` + new cookies | 401 `UNAUTHORIZED` (missing, unknown, expired, revoked, reused, inactive user; cookies cleared) |
| `POST /logout` | Public (idempotent) | none | 204, both cookies cleared | — |
| `GET /me` | `authenticate`; any role | none | 200 `{ user: AuthUser }` | 401 `UNAUTHORIZED` (no or invalid token, user deleted or inactive) |

No auth route restricts by role, so none has a 403 role case. The 403 tests for `authorize` are in 2.2.
`ACCOUNT_DISABLED` is the 403 case for `/login`.

**Business rules:**
1. Register: insert with `role` from the body (`customer` or `barber` only), `passwordHash = bcrypt(password, BCRYPT_COST)`, `emailVerified = false`, email already lowercased by `emailSchema`. A `23505` on `users_email_unique` becomes 409 `EMAIL_TAKEN` "An account with this email already exists". Catch it in the service and do not pre-check, so a race stays safe. On success, issue a session (rule 6) and return 201
2. Login: look up by lowercase email. If there is no user, still run `bcrypt.compare` against `DUMMY_HASH` so timing does not reveal whether the email exists. Wrong email or password → 401 `INVALID_CREDENTIALS` "Email or password is incorrect" (same message for both). Correct password but `is_active = false` → 403 `ACCOUNT_DISABLED`. Success → `touchLastLogin`, issue a session, 200
3. Refresh runs in one transaction:
   1. No cookie → 401. Otherwise `findRefreshTokenForUpdate(hashToken(cookie))`. Not found, or `expires_at <= now()` → 401
   2. If `revoked_at` is set: when `replaced_by_id` is set **and** `revoked_at > now() - 30 s` (the *reuse interval*), treat it as a harmless race (two tabs or parallel requests refreshing at once) and go on to step 4 without changing the old row. Otherwise it is **token reuse**: `revokeAllForUser(userId)`, log `warn { event: 'refresh_token_reuse', userId }`, 401
   3. Load the user. Missing or inactive → `revokeAllForUser`, 401
   4. Insert a new refresh token (7 days). If the old row is not yet revoked, `markRotated(old.id, new.id)` (sets `revoked_at` and `replaced_by_id`). Sign a new access token with the user's **current** role. Set both cookies and return the user
   - The `FOR UPDATE` lock makes concurrent refreshes of the same token run one after the other. The second one lands in the reuse interval and also succeeds
4. Logout: if a refresh cookie is present and matches an active row, revoke that row. Always clear both cookies and return 204, even with no cookie or an unknown token
5. Me: `authenticate`, then `findPublicUserById(req.user.id)`. Missing or inactive user → 401
6. "Issue a session" means: insert a refresh token row, sign an access token, call `setAuthCookies`. Every 401 from `/refresh` also calls `clearAuthCookies`
7. Never return `passwordHash` or `tokenHash`. Never log passwords, tokens, cookies or hashes. The pino redact list already covers `req.headers.cookie` and `res.headers["set-cookie"]`
8. CSRF: cookies are `sameSite=lax`, so a cross-site `POST` never carries them, and the body parser only accepts JSON. No CSRF token is needed in v1

**Edge cases:** email with spaces or capitals (normalised, so `Ali@X.com ` and `ali@x.com` collide → 409); a password of
exactly 72 characters (allowed) and 73 (400); extra body keys (400, `.strict()`); a refresh token presented after its
user was deleted (the cascade removed the row → 401); a token signed with another secret, with `alg: none`, or expired
(401 on `/me`).

**Tests:**
- Unit `lib/tokens.test.ts`: `signAccessToken then verifyAccessToken returns id and role`; `verifyAccessToken rejects an expired token`; `rejects a token signed with another secret`; `rejects alg none`; `rejects a payload with an unknown role`; `hashToken is deterministic and differs from the input`; `generateOpaqueToken returns 86 base64url chars for 64 bytes`
- Unit `cookies.test.ts`: `setAuthCookies sets httpOnly, SameSite=Lax, Path=/ and the right Max-Age`; `secure flag only in production`; `clearAuthCookies expires both cookies`
- Unit `config/env.test.ts`: `rejects a JWT secret shorter than 32 chars`; `BCRYPT_COST defaults to 12`; `TRUST_PROXY_HOPS defaults to 1`
- Unit shared `auth.test.ts`: `registerSchema rejects role admin`; `normalises email`; `requires phone`; `rejects unknown keys`; `loginSchema accepts any non-empty password`
- Unit `errorHandler.test.ts`: `500 log never contains Drizzle params` (R1)
- API `auth.db.test.ts` (Supertest + real DB; each test creates users with `test+<uuid>@example.com` and `afterAll` deletes them):
  - register: `201 customer sets both cookies and returns no hashes`; `201 barber`; `400 for role admin`; `400 for weak password`; `400 without phone`; `409 EMAIL_TAKEN for the same email in another case`; `stores email lowercase`
  - login: `200 sets cookies and updates last_login_at`; `401 INVALID_CREDENTIALS for wrong password`; `401 with the same message for an unknown email`; `403 ACCOUNT_DISABLED for an inactive user`; `400 for a missing password`
  - me: `200 returns the user with a valid cookie`; `401 without a cookie`; `401 with an expired token`; `401 with a token signed by another secret`; `401 after the user is deactivated`
  - refresh: `200 rotates the token and revokes the old row with replaced_by_id`; `401 without a cookie`; `401 for an unknown token`; `401 for an expired token`; `reused token after 30 s returns 401 and revokes every token of the user` (backdate `revoked_at` by 31 s with an UPDATE); `reused token within 30 s returns 200`; `two parallel refreshes with the same token both return 200`; `401 for an inactive user`
  - logout: `204 clears both cookies and revokes the token`; `204 without a cookie`; `refresh with a logged-out token returns 401`
  - `no auth response body contains passwordHash or tokenHash`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: API tests for each route, including wrong password and reused refresh token
- [ ] R1 and R2 fixed with tests; their MEMORY.md *Known issues* entries removed
- [ ] Register cannot create an admin
- [ ] Refresh tokens are stored only as HMAC hashes and rotate on every refresh
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass (DB tests run locally with `RUN_DB_TESTS=1` and in CI)

---

### Task 2.2 — Auth middleware and login rate limit

**Requirements:** BUILDPLAN 2.2 · FR-AUTH-04 · NFR-02, NFR-03 · ARCHITECTURE §6

**What to build:** three middleware functions that every later route uses, and rate limiters for the public auth routes.

**Files to create or change:**
- `apps/api/src/middleware/auth.ts`: `authenticate`, `optionalAuth`, `authorize(...roles: UserRole[])`
- `apps/api/src/middleware/rateLimit.ts`: `createRateLimiter({ windowMs, limit })` wrapping `express-rate-limit`
- `apps/api/src/middleware/auth.test.ts`, `apps/api/src/middleware/rateLimit.test.ts`
- `apps/api/src/modules/auth/routes.ts`: use `authenticate` on `/me`, attach the limiters

**Database:** none.

**Middleware behaviour:**

| Middleware | Behaviour |
|---|---|
| `authenticate` | Reads `req.cookies.access_token`, calls `verifyAccessToken`, sets `req.user = { id, role }`. Missing or invalid → 401 `UNAUTHORIZED` "Please log in". No DB lookup (the JWT lives 15 min; `/refresh` re-checks the DB) |
| `optionalAuth` | Same, but a missing or invalid token just leaves `req.user` undefined. Never fails, never clears cookies |
| `authorize(...roles)` | Must come after `authenticate`. No `req.user` → 401. Role not in `roles` → 403 `FORBIDDEN` "You do not have access to this resource" |

Route order everywhere: `rateLimiter? → authenticate → authorize(...) → validate(...) → controller`.

**Rate limits** (in-memory store, one limiter instance per `createApp()` call so tests stay isolated):

| Route | Limit | Key |
|---|---|---|
| `POST /auth/login` | 10 requests / 60 s (NFR-03) | `req.ip` (express-rate-limit's default key generator handles IPv6) |
| `POST /auth/register` | 10 / 60 s | `req.ip` |
| `POST /auth/forgot-password` (2.5) | 5 / 15 min | `req.ip` |

Every request counts, whatever its result. The limiter runs before `validate`. Over the limit → 429 with the normal
error shape `{ error: { code: 'RATE_LIMITED', message: 'Too many attempts. Try again in a minute.' } }` and the
`RateLimit` and `Retry-After` headers (`standardHeaders: 'draft-8'`, `legacyHeaders: false`).

**Edge cases:** `authorize()` used without `authenticate` (401, not a crash); an access token whose role was changed
in the DB (the old role lasts until the token expires, at most 15 min; see Open question 5); `X-Forwarded-For`
spoofing (only the configured number of proxy hops is trusted).

**Tests** (unit; a small Express app built in the test with `cookieParser`, the middleware and `errorHandler`; no DB):
- `authenticate returns 401 UNAUTHORIZED without a cookie`; `returns 401 for a malformed token`; `returns 401 for an expired token`; `sets req.user for a valid token`
- `optionalAuth continues without a cookie`; `continues with an invalid token and no req.user`; `sets req.user for a valid token`
- `authorize('admin') returns 403 FORBIDDEN for a customer`; `returns 403 for a barber`; `returns 200 for an admin`; `authorize('barber','admin') allows both`; `authorize returns 401 when authenticate did not run`
- Rate limit (Supertest on `createApp()`): `11th POST /auth/login in a minute returns 429 RATE_LIMITED with Retry-After` (empty body, so no DB is needed); `a different client IP is not limited` (`TRUST_PROXY_HOPS=1` and `X-Forwarded-For`); `register has its own counter`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: tests show 401 without cookie and 403 for the wrong role
- [ ] Login is limited to 10 attempts per minute per IP, with a 429 in the standard error shape
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 2.3 — Login and register pages, auth hook, navbar

**Requirements:** BUILDPLAN 2.3 · FR-AUTH-01, FR-AUTH-02 · SRS §3.1 (`/login`, `/register`) · NFR-04 · ARCHITECTURE §12 · CLAUDE.md §5

**What to build:** the two auth pages, a `useMe` hook, a site header with a role-aware user menu, and logout.

**Files to create or change:**
- `apps/web/src/app/(auth)/layout.tsx`: centered auth layout with the site header
- `apps/web/src/app/(auth)/login/page.tsx` + `apps/web/src/components/auth/login-form.tsx` (client)
- `apps/web/src/app/(auth)/register/page.tsx` + `apps/web/src/components/auth/register-form.tsx` (client) + `role-choice.tsx`
- `apps/web/src/components/auth/password-input.tsx` (input + show/hide toggle)
- `apps/web/src/components/auth/form-alert.tsx` (form-level error, `role="alert"`, `tabIndex={-1}`, receives focus)
- `apps/web/src/app/(public)/layout.tsx`, and move `app/page.tsx` to `app/(public)/page.tsx`
- `apps/web/src/components/layout/site-header.tsx` (server shell) + `user-menu.tsx` (client)
- `apps/web/src/lib/queries/auth.ts`: `useMe()`, `useLogin()`, `useRegister()`, `useLogout()`
- `apps/web/src/lib/auth-routes.ts`: `homeFor(role)`, `safeNext(value)` (extended in 2.4)
- `apps/web/src/lib/form-errors.ts`: `applyServerErrors(error, setError)` maps `VALIDATION_ERROR` `details.fieldErrors` and `EMAIL_TAKEN` onto fields
- shadcn: `input`, `label`, `field`, `radio-group`, `dropdown-menu`, `avatar`, `alert`, `separator`
- Tests next to each component (`*.test.tsx`) and `auth-routes.test.ts`

**Database / API:** none new; uses the 2.1 routes through `apiFetch`.

**Behaviour:**
- `useMe()`: TanStack Query key `['auth', 'me']`, `GET /api/v1/auth/me`. A 401 resolves to `null` (guest), not an error. `staleTime` 5 min
- `useLogin` / `useRegister`: on success `queryClient.setQueryData(['auth','me'], user)`, `router.replace(target)`, `router.refresh()`
- Target after login or register: `safeNext(searchParams.next)` if that path is allowed for the user's role (`requiredRoleFor` from 2.4), else `homeFor(role)`. `homeFor`: customer `/`, barber `/barber`, admin `/admin`
- `safeNext` accepts only paths that start with `/` and not with `//` or `/\`, and never `/login` or `/register` (no open redirect)
- `useLogout`: `POST /api/v1/auth/logout`, then `queryClient.clear()`, set me to `null`, `router.replace('/')`, `router.refresh()`, toast "You are logged out"
- `/register?role=barber` preselects Barber (used later by the "become a partner" banner). Default is Customer

**UI** (ui-ux-pro-max guidance: visible labels, inline errors linked with `aria-describedby`, validate on blur, a
password visibility toggle, paste and password managers allowed, errors announced with `role="alert"`; shadcn `Field`
+ `FieldLabel` + `FieldError`). Colors only from CLAUDE.md §5 tokens.
- **Auth layout:** `bg-background`, site header on top, then a single `Card` (`rounded-xl shadow-sm bg-card`) centered, `max-w-md w-full`, page padding `px-4 py-10 sm:py-16`, card padding `p-6 sm:p-8`. Title in Playfair (`font-heading text-2xl sm:text-3xl font-semibold`), one line of `text-muted-foreground` under it
- **`/login`** (server page with `metadata.title = 'Log in'`; the client form sits inside `<Suspense>` because it reads `useSearchParams` and `cacheComponents` is on):
  - Heading "Welcome back", subtext "Log in to book and manage your appointments"
  - Fields: Email (`type=email`, `autocomplete=email`, `inputMode=email`), Password (`PasswordInput`, `autocomplete=current-password`)
  - "Forgot password?" link (`text-brand`) right-aligned on the password label row, to `/forgot-password` (2.5)
  - Submit: full-width primary button "Log in", `min-h-11`
  - Footer: "New here? Create an account" link to `/register` (keeps `next`)
- **`/register`** (`metadata.title = 'Create account'`):
  - Heading "Create your account"
  - `RoleChoice`: shadcn `RadioGroup` with `aria-label="Account type"`, shown as two selectable cards side by side (stacked below 400 px). Each card has a lucide icon (`User` for Customer, `Store` for Barber), a bold label and one line of description ("Book haircuts and manage appointments" / "List your barbershop and take bookings"). The selected card gets `border-brand ring-2 ring-ring/40` plus a `Check` icon, so selection never relies on colour alone. The whole card is the click target, `cursor-pointer`, `min-h-11`; arrow keys move between options (Radix default)
  - Fields in order: Full name (`autocomplete=name`), Email, Phone (`type=tel`, `autocomplete=tel`, hint "e.g. 0300 1234567"), Password (`autocomplete=new-password`, with the hint "8–72 characters with a letter and a number" always visible under the field)
  - Submit "Create account" (primary). When Barber is selected the text is "Create barber account"
  - Footer: "Already have an account? Log in"
- **`PasswordInput`:** trailing icon button (`Eye` / `EyeOff`), `aria-label` "Show password" / "Hide password", `aria-pressed`, 44 px hit area, focus stays in the input on toggle
- **Validation:** React Hook Form with `zodResolver(loginSchema | registerSchema)`, `mode: 'onTouched'`. On a failed submit RHF focuses the first invalid field. Inline `FieldError` under each field, `aria-invalid` on the input
- **Server errors:** 401 `INVALID_CREDENTIALS` → `FormAlert` above the fields, "Email or password is incorrect", and focus moves to it. 403 `ACCOUNT_DISABLED` → "This account has been deactivated. Contact support." 429 → "Too many attempts. Try again in a minute." 409 `EMAIL_TAKEN` → error on the email field with a "Log in instead" link. `NETWORK_ERROR` or 500 → `FormAlert` "Something went wrong. Please try again." Field values are kept on error
- **Loading:** the submit button is disabled with `aria-busy`, a `Loader2` spinner (`animate-spin motion-reduce:animate-none`) and the text "Logging in…" / "Creating account…". Double submits are blocked
- **Site header** (`components/layout/site-header.tsx`): `bg-primary text-primary-foreground`, 64 px high, inner `max-w-6xl mx-auto px-4`. Left: wordmark "Barber Booking" (Playfair) linking to `/`. Right:
  - Loading (`useMe` pending): a 36 px `Skeleton` circle, so the header does not jump
  - Guest: "Log in" (ghost button styled for the dark bar) and "Sign up" (`bg-brand text-brand-foreground`). Both fit at 360 px
  - Logged in: `UserMenu` trigger is an `Avatar` with initials (or `avatarUrl`), `aria-label="Account menu for <name>"`. `DropdownMenu` content: name, email and role label (`USER_ROLE_LABELS`), separator, role links, separator, "Log out" (`LogOut` icon). Role links: customer → "My bookings" `/account/bookings` and "Profile" `/account/profile`; barber → "Dashboard" `/barber`; admin → "Admin panel" `/admin`. Links to pages not built yet are allowed (they 404 until their phase)
- **360 px:** single column, no horizontal scroll, inputs `text-base` (16 px, avoids iOS zoom), touch targets ≥ 44 px. Check 360, 768, 1024 and 1440
- **Keyboard:** natural tab order (role cards → fields → submit → footer link). The dropdown opens with Enter or Space and closes with Escape, returning focus to the trigger

**Edge cases:** a logged-in user opens `/login` (proxy sends them home, 2.4); `next` points to another site (ignored);
a slow `router.refresh` after success (the button stays busy until navigation starts); API down (`NETWORK_ERROR` alert).

**Tests** (Vitest + Testing Library, `next/navigation` and `apiFetch` mocked):
- `login-form`: `shows inline errors on empty submit and focuses email`; `sends a lowercased trimmed email`; `shows the incorrect-credentials alert and focuses it on 401`; `shows the rate-limit message on 429`; `disables the button while submitting`; `redirects to a safe next path`; `ignores an external next`
- `register-form`: `defaults to Customer`; `preselects Barber from ?role=barber`; `role cards are a radio group operable by keyboard`; `maps 409 EMAIL_TAKEN to the email field`; `maps VALIDATION_ERROR fieldErrors to fields`; `barber lands on /barber after sign up`
- `password-input`: `toggles visibility and updates aria-label and aria-pressed`
- `user-menu`: `guest sees Log in and Sign up`; `customer sees My bookings`; `barber sees Dashboard`; `admin sees Admin panel`; `Log out calls the API, clears the cache and goes home`
- `auth-routes.test.ts`: `homeFor maps each role`; `safeNext rejects //evil.com, https://evil.com, /\evil and /login`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: can register and log in from the browser; cookies are set on the Next.js origin through the `/api` rewrite (checked in dev tools: `access_token` and `refresh_token` on `localhost:3000`, httpOnly). Record the check in §8
- [ ] No token is ever readable from JavaScript or stored in `localStorage` (NFR-04)
- [ ] Loading, error, guest and logged-in states exist; works at 360 px; visible focus rings; touch targets ≥ 44 px
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 2.4 — Route protection, /403, auto refresh

**Requirements:** BUILDPLAN 2.4 · FR-AUTH-05 · ARCHITECTURE §6 · SRS §3.1 (404, 403)

**What to build:** Next.js 16 renamed `middleware.ts` to **`proxy.ts`**. The feature is the same (see
`node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md`). ARCHITECTURE §4 and §6 still say
`middleware.ts`; update both in this task. Also build the `/403` page, a styled 404, placeholder landing pages, and
refresh-once logic in `apiFetch`.

**Files to create or change:**
- `apps/web/src/proxy.ts` and `apps/web/src/lib/proxy-auth.ts` (pure logic, testable) + `proxy-auth.test.ts`
- `apps/web/src/lib/auth-routes.ts`: add `PROTECTED_PREFIXES` and `requiredRoleFor(pathname)`
- `apps/web/src/lib/api.ts` (+ `api.test.ts`): refresh once and retry
- `apps/web/src/app/(public)/403/page.tsx` + `components/auth/switch-account-button.tsx` (client)
- `apps/web/src/app/not-found.tsx` (styled 404)
- Placeholders: `apps/web/src/app/(customer)/account/page.tsx`, `apps/web/src/app/barber/page.tsx`, `apps/web/src/app/admin/page.tsx`
- `apps/web/package.json` (`jose`), `docs/ARCHITECTURE.md` §4 and §6

**Route rules** (`requiredRoleFor`; a prefix matches only when followed by `/` or the end of the path):

| Path prefix | Allowed role | Logged out | Wrong role |
|---|---|---|---|
| `/account`, `/book` | `customer` | `/login?next=<path+query>` | `/403` |
| `/barber` | `barber` | same | `/403` |
| `/admin` | `admin` | same | `/403` |
| `/login`, `/register` | guests | page shows | logged-in user → `homeFor(role)` |
| everything else | anyone | page shows | — |

Admins do not get into `/account`, `/book` or `/barber` (Open question 3).

**`proxy.ts` behaviour** (Node.js runtime, the Next 16 default; `matcher: ['/account/:path*', '/book/:path*', '/barber/:path*', '/admin/:path*', '/login', '/register']`, so `/api`, `_next` and static files never reach it):
1. Read `access_token`. Verify with `jose.jwtVerify(token, secret, { algorithms: ['HS256'], issuer: 'barber-api', audience: 'barber-web' })` and parse `role` with `userRoleSchema`
2. Valid → apply the table above: `NextResponse.next()`, redirect to `/403`, or redirect home from `/login` and `/register`
3. Missing or invalid, and a `refresh_token` cookie exists → `POST ${API_URL}/api/v1/auth/refresh` with header `cookie: refresh_token=<value>` and a 3 s timeout. On 200: read `response.headers.getSetCookie()`, take the new access token, apply the table, and append every `Set-Cookie` to the outgoing response. Also overwrite the `cookie` request header through `NextResponse.next({ request: { headers } })`, so server components in the same request see the new token. On any failure: a protected route redirects to `/login?next=...` and deletes both cookies; `/login` and `/register` just show
4. Missing, and no refresh cookie → a protected route redirects to `/login?next=...`; guest pages show
5. `JWT_ACCESS_SECRET` missing → throw at module load with a clear message (fail fast; never treat everyone as logged in)
6. This is UX only. The API is the real gate (ARCHITECTURE §6)

**`apiFetch` refresh-once** (browser only; server-side calls never retry):
- On a 401 from any path except `/api/v1/auth/{login,register,refresh,logout,forgot-password,reset-password}`, call `POST /api/v1/auth/refresh` once and retry the original request once
- One shared in-flight promise, so parallel 401s trigger a single refresh request
- Refresh fails → throw the original `ApiError(401)`. If `requiredRoleFor(window.location.pathname)` is not null, also `window.location.assign('/login?next=' + encodeURIComponent(path))`. On public pages nothing redirects; the guest stays a guest
- `useMe` relies on this, so an expired access token with a valid refresh token silently becomes a fresh session

**UI:**
- **`/403`** (server component, `metadata.title = 'Access denied'`, `robots: { index: false }`): centered like the auth layout. `ShieldAlert` icon (48 px, `text-muted-foreground`, `aria-hidden`), heading "You don't have access to this page" (Playfair), text "This area is for a different type of account.", a primary button "Go to home page" (`/`) and an outline button "Switch account" (`SwitchAccountButton`: log out, then `/login`). The buttons stack full-width at 360 px
- **404** (`not-found.tsx`): same layout, `SearchX` icon, "Page not found", primary button "Back to home"
- **Placeholders** (`/account`, `/barber`, `/admin`): site header plus one card "Signed in as <name> (<role>)" and "This area is coming soon.", with a muted note naming the task that builds it (5.6; 3.9 and 6.5; 9.1). Uses `useMe` with a `Skeleton` loading state. Replaced by the real pages in those phases

**Edge cases:** expired access + valid refresh on a hard page load (proxy refreshes, no login page); the same refresh
token used by two prefetches at once (the API reuse interval from 2.1 rule 3 lets both succeed); expired access +
revoked refresh (redirect to login, cookies deleted); `next` keeps the query string (`/book/abc?service=1`); API down
during the proxy refresh (treated as logged out; the login page still loads).

**Tests:**
- Unit `proxy-auth.test.ts` (tokens signed with `jose` in the test; `fetch` mocked):
  - `customer visiting /admin is redirected to /403`; `barber visiting /account is redirected to /403`; `admin visiting /barber is redirected to /403`
  - `logged-out user visiting /barber/shop is redirected to /login?next=%2Fbarber%2Fshop`; `next keeps the query string`
  - `barber visiting /barber passes`; `logged-in customer visiting /login is redirected to /`
  - `expired access with valid refresh passes and forwards Set-Cookie`; `expired access with failed refresh redirects to login and deletes cookies`; `token signed with another secret counts as logged out`
- Unit `auth-routes.test.ts`: `requiredRoleFor maps each prefix and returns null for public paths`; `does not match /barbershop or /administrator`
- Unit `api.test.ts`: `retries once after a successful refresh`; `parallel 401s trigger one refresh`; `does not refresh for /api/v1/auth/login`; `redirects to /login when refresh fails on a protected page`; `does not redirect on a public page`; `does not retry on the server`
- Component: `403 page shows both actions`; `switch account logs out then goes to /login`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: customer visiting `/admin` → `/403`; logged-out user → `/login?next=`
- [ ] An expired access token with a valid refresh token never shows the login page
- [ ] ARCHITECTURE §4 and §6 say `proxy.ts`; the decision is logged in MEMORY.md
- [ ] `/403` and 404 have clear actions, work at 360 px, and show focus rings
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 2.5 — Forgot and reset password (P2)

**Requirements:** BUILDPLAN 2.5 · FR-AUTH-06 (forgot-password half) · SRS §3.1 (`/forgot-password`, `/reset-password`) · ARCHITECTURE §6, §10

**What to build:** two API routes, a link-delivery stub that 8.1 replaces, and two pages.

**Files to create or change:**
- `apps/api/src/modules/auth/{routes,controller,service,repository}.ts` (extend)
- `apps/api/src/modules/auth/reset-link.ts`: `deliverResetLink({ to, url })`. In `development` and `test` it logs `info { event: 'password_reset_link', to, url }`. In `production` it logs `warn { event: 'password_reset_link_not_sent' }` without the URL (no email service until 8.1). It is injected into the service, so tests can capture the URL
- `apps/api/src/modules/auth/password-reset.db.test.ts`
- `apps/web/src/app/(auth)/forgot-password/page.tsx` + `components/auth/forgot-password-form.tsx`
- `apps/web/src/app/(auth)/reset-password/page.tsx` + `components/auth/reset-password-form.tsx`
- `apps/web/src/lib/queries/auth.ts` (`useForgotPassword`, `useResetPassword`)

**Database:** `password_reset_tokens` from Phase 1. Repository: `invalidateResetTokens(userId)` (sets `used_at` on
unused rows), `insertResetToken({ userId, tokenHash, expiresAt })`, `consumeResetToken(tokenHash)` =
`UPDATE password_reset_tokens SET used_at = now() WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now() RETURNING user_id`
(atomic single use), `updatePassword(userId, passwordHash)`.

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `POST /api/v1/auth/forgot-password` | Public. Rate limit 5 / 15 min / IP | `forgotPasswordSchema` | 202 `{ message: 'If an account exists for this email, we sent a reset link.' }` | 400 `VALIDATION_ERROR`, 429 `RATE_LIMITED` |
| `POST /api/v1/auth/reset-password` | Public | `resetPasswordSchema` | 200 `{ message: 'Password updated. Please log in.' }`, both cookies cleared | 400 `VALIDATION_ERROR`, 400 `RESET_TOKEN_INVALID` |

No role restriction, so no 403 case.

**Business rules:**
1. Forgot: always 202 with the same body, whether or not the email exists or is active (no account enumeration). If an active user exists: `invalidateResetTokens`, create a 32-byte opaque token, store `hashToken(token)` with `expires_at = now() + 30 min`, and call `deliverResetLink({ to: email, url: APP_URL + '/reset-password?token=' + token })`
2. Reset, in one transaction: `consumeResetToken(hashToken(token))`. No row → 400 `RESET_TOKEN_INVALID` "This reset link is invalid or has expired". Otherwise `updatePassword` with a new bcrypt hash, `revokeAllForUser(userId)` (logs out every device), clear cookies, 200
3. Inactive users never get a link. The user is not logged in automatically after a reset

**UI** (auth layout from 2.3):
- **`/forgot-password`**: heading "Reset your password", text "Enter your account email and we'll send you a link.", an Email field and the primary button "Send reset link". On 202 the form is replaced by a success panel (`MailCheck` icon, the API message, "Back to log in" link). In development the panel adds a muted note "Dev: the link is in the API log". 429 → `FormAlert`
- **`/reset-password?token=`**: the page sets `metadata.referrer = 'no-referrer'` so the token never leaks in a `Referer` header. No token in the URL → error state "This reset link is invalid" with a "Request a new link" button. Fields: New password (`PasswordInput`, `autocomplete=new-password`, strength hint) and Confirm password (client-side match check with `.refine`). On 200: toast "Password updated. Please log in." then `router.replace('/login')`. 400 `RESET_TOKEN_INVALID` → `FormAlert` with a "Request a new link" link
- Same loading, focus and 360 px rules as 2.3

**Edge cases:** two forgot requests (only the newest link works); a link used twice (the second gets 400); a link older
than 30 min (400); an unknown email (202, no URL logged); a reset while logged in on another device (that device's
next refresh fails, so it goes to login).

**Tests:**
- API `password-reset.db.test.ts`: `forgot returns 202 and delivers a link for an active user`; `forgot returns the same 202 for an unknown email and delivers nothing`; `forgot delivers nothing for an inactive user`; `a second forgot invalidates the first link`; `reset with a valid token updates the password and login works with the new one`; `reset revokes all refresh tokens`; `reset twice with the same token returns 400 RESET_TOKEN_INVALID`; `expired token returns 400` (backdate `expires_at`); `weak new password returns 400 VALIDATION_ERROR`; `stored token is a hash, not the raw token`
- Unit: `deliverResetLink logs the url outside production and never in production`; `6th forgot-password in 15 minutes returns 429`
- Component: `forgot form shows the success panel on 202`; `reset form shows an error when the token is missing`; `reset form checks that passwords match`; `reset form shows RESET_TOKEN_INVALID with a new-link action`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: reset works end to end (forgot → link from the API log → new password → log in)
- [ ] Links are single use and expire after 30 minutes; only hashes are stored
- [ ] The forgot response never reveals whether an email is registered
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 2.6 — Email verification (P3) ⏭ deferred to Phase 8

Needs the email service (8.1). When it is picked up: add `email_verification_tokens` in a migration (same shape as
`password_reset_tokens`), `POST /auth/verify-email` and `POST /auth/resend-verification`, set `users.email_verified`,
show an "unverified" banner, and make `POST /bookings` return 403 for unverified customers. Seeded demo users must be
created verified so the demo keeps working.

## 5. Implementation order

1. **2.1** first. R1 must land before any route can log a DB error that carries a password hash. Shared schemas, error codes, env vars and token helpers are used by every other task. `/me` needs `authenticate`, so build `authenticate` in this commit
2. **2.2** next: adds `optionalAuth`, `authorize`, the rate limiters and all middleware tests
3. **2.3**: the pages need the live API from 2.1
4. **2.4**: protection and refresh build on `auth-routes.ts`, `useMe` and the header from 2.3
5. **2.5** last: it is P2 and reuses the auth layout, `PasswordInput` and `FormAlert` from 2.3

Commits: `fix(api): phase 1 review notes`, `feat(api): 2.1 auth routes and sessions`,
`feat(api): 2.2 auth middleware and rate limit`, `feat(web): 2.3 login, register and navbar`,
`feat(web): 2.4 route protection and auto refresh`, `feat(auth): 2.5 forgot and reset password`.

## 6. Risks and open questions

| # | Question or risk | Proposed answer | Needs human? |
|---|---|---|---|
| 1 | Expired access token on a page load: redirect to login, or refresh inside `proxy.ts`? | Refresh inside `proxy.ts` (task 2.4, step 3). Users stay logged in for 7 days without a login page every 15 min | Yes, confirm |
| 2 | Parallel refreshes (two tabs, prefetches) under strict rotation look like token theft and would log the user out | A 30 s *reuse interval*: a rotated token can still be refreshed within 30 s of rotation. After that, reuse revokes every session of the user. Same idea as Auth0's reuse interval | Yes, confirm |
| 3 | Can admins open `/account`, `/book` or `/barber`? | No. Each area is for one role; admins get 403 and use `/admin`. Admin views of shops and bookings come in Phase 9 | Yes, confirm |
| 4 | Register logs the user in straight away (no email check until 2.6) | Yes, auto-login. Customers go to `next` or `/`, barbers to `/barber` (a placeholder now; 3.8 sends barbers without a shop to `/barber/onboarding`) | No |
| 5 | Role changes or deactivation take up to 15 min to reach API routes, because `authenticate` trusts the JWT | Accepted (no DB lookup per request). `/refresh` and `/me` check the DB. 9.3 deactivation calls `revokeAllForUser` | No |
| 6 | Token reuse revokes *all* sessions of the user, because there is no token-family column | Accepted. It only happens on likely theft. No schema change | No |
| 7 | Register reveals that an email is taken (409) | Accepted, normal for sign-up. Login and forgot-password never reveal it | No |
| 8 | `req.ip` behind Vercel → Render: with 1 trusted hop, every user could share Vercel's IP and one login limit | `TRUST_PROXY_HOPS` env var now (default 1, right for local dev). Task 12.3 checks the real `X-Forwarded-For` chain and sets the value (likely 2) | No (Phase 12) |
| 9 | The in-memory rate-limit store resets on restart and is per instance | Accepted on a single free Render instance. No Redis (banned) | No |
| 10 | In production, forgot-password sends nothing until 8.1 exists | Accepted; production deploy is Phase 12, after 8.1 | No |
| 11 | Local `.env` still has `change-me` JWT secrets, which the new min-32 rule rejects | Done: Claude generated two random 64-char secrets into the local `.env` (2026-11-17). Production secrets are set separately in Phase 12 | No (done) |
| 12 | Next.js 16 `cacheComponents` needs components that use `useSearchParams` or `cookies()` inside `<Suspense>` | Forms that read `next` or `token` are client components wrapped in `<Suspense>` with a skeleton card fallback | No |

### Answers (human, 2026-11-17)

1. **Refresh inside `proxy.ts`:** yes, as specified in task 2.4
2. **Reuse interval:** human left it to Claude. Keep the 30 s reuse interval as specified in 2.1 rule 3. It avoids false logouts from parallel tabs and prefetches, and reuse after 30 s still revokes every session
3. **Admin access:** admins cannot open `/account`, `/book` or `/barber` (403), as specified in 2.4. Admins will see all customers and barbers, approve barber shops and remove profiles from the admin panel. That is Phase 9 work (9.2 shop approval, 9.3 user management) and is not built in this phase
4. **JWT secrets:** generated by Claude into the local `.env` (Open question 11)

## 7. Phase verification checklist

- [ ] Every in-scope task meets its acceptance criteria
- [ ] BUILDPLAN *Definition of done* holds for every task (loading, empty and error states; 360 px; tests including 403 cases)
- [ ] Manual browser check in dev: register a customer → navbar menu → visit `/admin` → `/403`; log out → visit `/account` → `/login?next=%2Faccount`; log in → back on `/account`; register a barber → `/barber`; forgot → link from the API log → reset → log in
- [ ] ARCHITECTURE §4, §6 and §13 updated (`proxy.ts`, reuse interval, `JWT_REFRESH_SECRET` use, new env vars); MEMORY.md decisions log updated
- [ ] MEMORY.md tracker, pipeline and session log updated; R1 and R2 removed from *Known issues*; 2.6 marked ⏭
- [ ] No secrets committed. New env vars are in `.env.example` and CI

## 8. Implementation notes

Commits from base `bd6c961`: `b0f6dfa` (review fixes R1, R2), `394bfd1` (2.1), `8d6c16f` (2.2), `6606de8` (2.3),
`e0a7072` (2.4), `1e49cbe` (2.5).

**Deviations and additions**
1. `authenticate` was built in the 2.1 commit, because `/me` needs it (§5 allowed this). 2.2 added `optionalAuth`, `authorize` and the rate limiters
2. `requiredRoleFor`, `PROTECTED_PREFIXES` and a `postAuthTarget(next, role)` helper landed in `lib/auth-routes.ts` in 2.3 instead of 2.4, because the login and register redirects already need them
3. `useForgotPassword` and `useResetPassword` were added to `lib/queries/auth.ts` in the 2.3 commit together with the other auth hooks
4. Shared schemas got friendly messages (`Enter a valid email address`, `Enter at least 2 characters`, `Enter a valid phone number`, the password rule message), because the forms show Zod messages as they are. No rule changed
5. The refresh token lookup computes `isExpired` and `inReuseInterval` in SQL (`now()`), so the 30 s reuse interval and the expiry use the database clock, not the API clock
6. `serializeError` (R1) also keeps the cause's message as `causeMessage`, cut before any `params:` line
7. `createApp` accepts an optional `deliverResetLink` so tests capture reset links. `authRoutes` takes `Partial<AuthServiceDeps>`
8. `apiFetch` exports a `navigation` object (`navigation.assign`) so tests can check the login redirect; jsdom does not allow replacing `window.location`
9. `proxy.ts` reads `JWT_ACCESS_SECRET` on each request (still throws when it is missing or shorter than 32 characters). At module load the root `.env` might not be in `process.env` yet
10. New `apps/web/scripts/next-with-env.mjs`: `npm run dev` and `npm start` load the repo-root `.env` before starting Next.js. `next dev` resets `process.env` from `apps/web`, which dropped the root values, so `proxy.ts` never saw `JWT_ACCESS_SECRET`. `node --env-file-if-exists` does not work, because Next forwards it into `NODE_OPTIONS` and Node 22.11 rejects it there. Vercel uses dashboard variables, so production is unaffected
11. The `/403` page lives in the `(public)` group. Placeholders use a shared `ComingSoon` component. `CenteredCard` is shared by the auth pages, `/403`, 404 and the placeholders
12. shadcn `Input` was changed to `h-11 rounded-lg` and `text-base` at every width (44 px touch target, no iOS zoom)
13. `zod` was added to `apps/web` dependencies (same version as the other packages), because the reset form builds a browser-only schema with a confirm field
14. Web tests: `src/test/render.tsx` (QueryClient wrapper) and Radix jsdom shims in `src/test/setup.ts`, guarded so Node-environment tests (`proxy-auth.test.ts`) still run
15. `NETWORK_ERROR` shows "Could not reach the server. Check your connection and try again." instead of the generic "Something went wrong. Please try again." (still used for 500s). It tells the user what to fix (review note)
16. Review fix: the 30 s reuse interval now applies only while the rotated token's successor is still active, so logout, password reset and reuse detection also end the grace window. The Postgres pool connect timeout went from 10 s to 20 s, because cold Neon connections took over 10 s

**Checks done**
- Lint, typecheck, `npm test` (api 148 including real-DB tests on Neon, web 78, shared 34) and `npm run build` pass
- Live in dev through `localhost:3000`: register and login set `access_token` and `refresh_token` on the Next.js origin (`HttpOnly`, `SameSite=Lax`, `Path=/`); `/me` works with them; wrong password gives 401
- Live proxy: guest on `/admin`, `/account`, `/barber/shop` and `/book/abc?service=1` gets `/login?next=` with the query kept; a customer on `/admin` and `/barber` gets `/403`; `/account` loads; `/login` sends a logged-in customer to `/`; a refresh cookie alone loads `/account` with two new `Set-Cookie` headers
- Live reset: forgot → link from the API log → reset page 200 with `referrer: no-referrer` → reset 200 → second use 400 → old password 401 → new password 200

**Not checked**
- The pages were not viewed in a real browser at 360, 768, 1024 and 1440 px. Layout follows the spec and component tests cover behaviour, but a visual pass is still open (also open from task 0.5)
