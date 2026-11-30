# Phase 11 — Polish — Review

| Field | Value |
|---|---|
| Phase | 11 — Polish |
| Date | 2026-12-01 |
| Reviewer | `phase-reviewer` agent (separate context, read-only) |
| Base commit | `bc2f429` |
| Head commit | `ccc8de5` |
| Spec | `docs/specs/phase-11-polish.md` |

---

## Verdict: PASS WITH NOTES

I have not raised this to CHANGES REQUIRED, for two reasons:
- **Google sign-in finding.** By the security rubric it would be High once Google sign-in is turned on. The feature is off with no keys set, and the user said in this session that they are leaving Google sign-in unconfigured for now. I list it as Medium, with "must fix before setting `GOOGLE_CLIENT_*`".
- **API test failures.** The full API run had 8 failures. Every one was a Neon `ECONNRESET` or a 30 s timeout, and every affected file passes when run alone (see Checks).

If you want the rubric applied literally, the verdict is CHANGES REQUIRED for both reasons.

## Checks
| Check | Result |
|---|---|
| npm run lint | pass (eslint + prettier, exit 0) |
| npm run typecheck | pass (exit 0) |
| npm test | web 588/588 pass, shared 91/91 pass. API full run with `RUN_DB_TESTS=1` against Neon: 1277 passed, 8 failed, 17 skipped |
| API failures re-run alone | `kb.db.test.ts` 27/27, `admin-catalog.db.test.ts` 8/8, `staff.db.test.ts` 15/15, `barber-actions.db.test.ts` 14/14 (second try; first try had 1 failure in "two parallel barber actions"), `admin-audit-coverage.db.test.ts` 43/43 (second try; first try stalled 830 s, then 12 tests failed in a cascade) |

The 8 full-run failures were `Client network socket disconnected before secure TLS connection`, `read ECONNRESET`, and 30 s timeouts. The `admin-catalog` 401 and `UNAUTHORIZED` assertions came right after a 23-minute stall, which is consistent with the access-token cookie expiring mid-file. None of them points at Phase 11 code. The concurrency test failing once and then passing is worth watching in CI.

## Task conformance
| Task | Status | Notes |
|---|---|---|
| 11.1 | met | Shared `ErrorState` / `EmptyState` / `PageSkeleton` exist. `error.tsx` in every route group uses `retry()`, plus `global-error.tsx`. `route-coverage.test.ts` enforces it. 404 and 403 pages have noindex, re-login and role home. Hydration fix uses `useSyncExternalStore` and has a `renderToString` test. Search `key`, the favourites empty-page state and `ChatBoundary` are in place |
| 11.2 | met | `GET /shops/sitemap` reuses `publicShopWhere`, caps at 50k and has the cache header, with tests. `sitemap.ts` calls `connection()` and falls back to static pages. `robots.ts`, `metadataBase` and JSON-LD (escaped) are done. The `/og` route instead of `opengraph-image` is recorded in note 6 |
| 11.3 | met (live items recorded) | Skip link, `ThemeToggle` with hydration placeholder, `*-text` tokens recorded in CLAUDE.md §5, 44 px hit areas, time-off field error. Lighthouse a11y 100 is recorded. Perf gap recorded in note 9 per §6 Q10. axe deferred with 11.5 |
| 11.4 | met | Four static prerendered pages, footer groups, tests |
| 11.5 | deferred | Deferred by the human, recorded in spec §2 and note 1 |
| 11.6 | met, with a security gap | PKCE, signed state, `jose` issuer/audience check, admin refused, 503 when off, env both-or-neither, tests with the fake Google and a local JWKS. See Findings 1 and 3 |
| 11.7 | partly met | `PATCH /auth/me` has Zod, `authorize('customer','barber')`, id from the token, and tests for 401, 403 (admin) and 400. Unrecorded deviation: the page always shows "Change password" (Finding 2) |
| 11.8 | met | Rows a to j are fixed, each with a regression test. (e) used a different approach, recorded in note 2 |

## Findings

### [Medium, latent: High once Google sign-in is enabled] Google sign-in links to an unverified local account (pre-registration account takeover)
- **Where:** `apps/api/src/modules/auth/service.ts`, about lines 287-296 (`googleSignIn`, the email-match branch), and `apps/api/src/modules/auth/repository.ts` `linkGoogleAccount`
- **Problem:** An attacker registers `victim@gmail.com` with a password they choose. The email is never verified, and password login does not require a verified email (`login()` has no `emailVerified` gate). When the real owner later uses "Continue with Google", the code links their Google id to the attacker's row, sets `email_verified = true` and keeps the attacker's password hash. It does not revoke existing refresh tokens. The attacker can then log in with their password, or keep their open session, and read the victim's bookings, phone and reviews.
- **Evidence:**
  ```ts
  if (byEmail) {
    if (byEmail.role === 'admin') throw new GoogleSignInRefused('google_admin');
    if (!byEmail.isActive) throw new GoogleSignInRefused('account_disabled');
    user = await repo.linkGoogleAccount(tx, byEmail.id, profile);
  ```
  `linkGoogleAccount` sets `googleSub` and `emailVerified: true` but leaves `passwordHash` alone. The test "callback links an existing verified-email account" asserts `hash` is not null and never covers an unverified local row.
- **Fix:** Select `email_verified` in `findUserByEmailForUpdate`. If the local row is unverified, either refuse with a new `/login?error=google_link_unverified`, or link but set `password_hash = NULL` and revoke every refresh token of that user in the same transaction. Add a test: "linking an unverified local account clears its password and sessions" (or "refuses"). Must be fixed before `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` are set. Record it in MEMORY Known issues if deferred.

### [Medium] Profile page shows "Change password" to Google-only accounts (unrecorded spec deviation)
- **Where:** `apps/web/src/components/account/profile-view.tsx:43-45`
- **Problem:** Spec 11.7 says the page shows "Change password" "unless the account is Google-only". The card always renders. `AuthUser` has no field that tells the client the account has no password (grep for `hasPassword` finds nothing). A Google-only user only learns this after submitting and getting 400 `NO_PASSWORD`. The deviation is not in *Implementation notes*.
- **Fix:** Add `hasPassword: boolean` to `AuthUser` (from `password_hash IS NOT NULL` in `publicUserColumns` / `toAuthUser`). Hide the card or replace it with a "Set a password via Forgot password" hint, and add a web test. Or record the deviation in spec §8. It is latent while Google is off.

### [Low] Google sign-in loose ends against the spec
- **Where:** `apps/api/src/modules/auth/google-controller.ts:157`, `apps/api/src/modules/auth/routes.ts` (the `googleLimiter` near the end of `authRoutes`), `apps/web/src/app/(public)/privacy/page.tsx:49-62`
- **Problem:**
  1. Spec rule 5 wants an `auth_google_admin_refused` log line with ids. It logs `{ event }` only, because `GoogleSignInRefused` carries no user id.
  2. Spec says `/auth/google*` "share the login limiter". A separate `createRateLimiter` instance is used, so an IP gets 10 password logins plus 10 Google attempts per minute.
  3. The privacy page says the app uses "two session cookies" and lists processors without Google. It omits the `oauth_state` cookie, Google as a sign-in processor, and the Google profile picture stored in `avatar_url`.
- **Fix:**
  1. Add `userId` to `GoogleSignInRefused` for the admin case and log it.
  2. Pass `loginLimiter` to the Google routes.
  3. Add one sentence each to the Cookies and processors sections.

## Good practices worth keeping
- The OAuth state is an HMAC-signed, path-scoped, 10-minute cookie compared with `timingSafeEqual`. Every callback failure is a redirect, and codes and tokens are never logged.
- `route-coverage.test.ts` turns "no blank screens" into an enforced invariant, not a one-off audit.
- Each 11.8 carry-over fix shipped with a targeted regression test, including a real two-connection lock test for the KB delete race.

---

## Fixes after review

All three findings were fixed in `dd47ffb` (`fix(auth): phase 11 review fixes`), although none was Critical or High. Finding 1 becomes High as soon as Google sign-in is configured.

## Re-review

Reviewer: `phase-reviewer` agent on `git diff ccc8de5..dd47ffb`, 2026-12-01.

### Verdict: PASS WITH NOTES

All three findings from the previous report are fixed. All checks pass. Three new Low items were found and nothing blocks the phase.

| Check | Result |
|---|---|
| npm run lint | pass |
| npm run typecheck | pass |
| npm test (touched files only) | API `src/modules/auth` (`RUN_DB_TESTS=1`): 91/91 · web account, barber, user-menu: 102/102 · shared: 91/91 |

| # | Finding | Status |
|---|---|---|
| 1 | Google sign-in links to an unverified local account | **resolved**: password cleared and refresh tokens revoked in the same transaction under the row lock; an end-to-end test proves the squatter's password and old session are dead |
| 2 | Profile shows "Change password" to Google-only accounts | **resolved**: `hasPassword` comes from `password_hash IS NOT NULL` (the hash is never selected); `PasswordCard` is used on the profile page and barber Settings, and is tested |
| 3a | Admin refusal logged without user id | **resolved** |
| 3b | Separate Google rate limiter | **resolved**: shares `loginLimiter` |
| 3c | Privacy page missing `oauth_state` / Google | **resolved** |

New findings (all Low):
- **Squatter's access token stays valid for up to 15 minutes after the link.** `authenticate` has no DB lookup, so a squatter who is signed in keeps the JWT until it expires. ARCHITECTURE §6 accepts this window, and change-password and reset-password behave the same way. No fix needed.
- **The linked account keeps the squatter's role and data.** If the squatter registered as a barber, the real owner gets a barber account, possibly with the squatter's data. The takeover itself is closed, so the impact is confusion, not access. Optional: log `auth_google_linked_unverified` with the user id.
- **No `SettingsView` test for the Google-only branch.** It is covered only through the `PasswordCard` unit test. Optional: add one test with `makeAuthUser({ hasPassword: false })`.
