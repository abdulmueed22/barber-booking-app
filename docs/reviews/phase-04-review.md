# Phase 04 — Public browsing and search — Review

| Field | Value |
|---|---|
| Phase | 04 — Public browsing and search |
| Date | 2026-11-19 |
| Base commit | `2d11ffd` |
| Head commit | `610fe59` |
| Reviewer | `phase-reviewer` agent (fresh context, read-only) |

---

## Verdict: PASS WITH NOTES

I found no Critical or High issues, and lint, typecheck and tests all pass. There are 3 Medium and 4 Low findings below.

## Checks
| Check | Result |
|---|---|
| npm run lint | pass (eslint clean, "All matched files use Prettier code style!") |
| npm run typecheck | pass (api, web, shared) |
| npm test | pass. api 368 passed, 1 skipped (39 files; the skip is the opt-in `PERF=1` test, and the DB tests ran against Neon, 1079 s). web 218 passed (43 files). shared 64 passed (6 files). Exit 0 |

## Task conformance
| Task | Status | Notes |
|---|---|---|
| 4.1 | met | One CTE query plus a count. Visibility rule (approved shop and active owner), LIKE escaping, trigram matching, bookable-service rule, Haversine with a bounding box first, stable tie-breakers. All SQL is parameterised and columns are explicit. Every filter and sort has a DB test. The TypeScript and SQL open-now checks run the same fixture table |
| 4.2 | met | The profile uses 5 parallel queries after the shop lookup. Non-public or malformed slugs and ids get 404 with the same body as an unknown one. Reviews return only the shortened author name. Every role gets the same body |
| 4.3 | met | Static shell with data streamed after `connection()`. Plain GET hero form. Inline error and empty states. Home Lighthouse is 85 mobile, 99 desktop |
| 4.4 | met | The URL holds all filter state and parsing drops bad values quietly. Desktop filters apply at once; sheet filters apply only on "Show results". Chips, link-based pagination, no-results suggestions, past-the-last-page state |
| 4.5 | partly met | `generateMetadata`, gallery and lightbox, services, staff, hours, map, reviews and Book now are all in place. Not-found answers HTTP 200, not 404 (recorded deviation, see M2). Mobile Lighthouse on the shop page is 73, under the 80 target (recorded, see M3) |
| 4.6 | met | Location is asked for only on click, coordinates are rounded to 3 decimals, radius select, list/map toggle, sr-only list of shops under the map |
| 4.7 | met | `authenticate` + `authorize('customer')` + `noStore`. Ownership comes from `req.user.id`. The 200 cap is checked inside a transaction that locks the user row. Table-driven 401/403 tests, a two-customer isolation test, and a 409 test |

## Findings

### [Medium] "Try again" on the error pages does not refetch the server data
- **Where:** `apps/web/src/app/(public)/shops/error.tsx:7,39` and `apps/web/src/app/(public)/shops/[slug]/error.tsx:7,14`
- **Problem:** Both boundaries call `reset()`. In Next 16.4.6 (installed), `reset()` only clears the error state and re-renders the children *without re-fetching*. So when the API failure came from a server component (`searchShops` or `getShop`), "Try again" does not reload the data. The recovery action the spec asks for does not work.
- **Evidence:** `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/error.md:155-157`: "In most cases, you should use `retry()` instead ... `reset()` ... re-render the error boundary's children without re-fetching the contents". `retry` is stable since v16.3.0 (line 331).
- **Fix:** Take `retry` from the props and call `retry()`. Add a small test.

### [Medium] Unknown or pending shop slug answers HTTP 200 (soft 404)
- **Where:** `apps/web/src/app/(public)/shops/[slug]/page.tsx:27,82`. The decision is recorded in spec §8, ARCHITECTURE §12 and MEMORY Known issues.
- **Problem:** The 4.5 acceptance criterion "An unknown or pending slug shows the not-found page with HTTP 404" is not met. The not-found UI carries `noindex`, so search engines should not index it, but crawlers and monitoring still see a 200. The deviation is properly recorded, so this is not blocking.
- **Fix:** Keep it as planned for 11.2: either a slug check in `proxy.ts` or a status-aware route. Make sure 11.2 actually picks it up.

### [Medium] NFR-08 is not met for the shop page and results page on mobile
- **Where:** spec §8 Lighthouse table (`/shops/fade-studio` 73 mobile, `/shops?city=Lahore` 71 mobile)
- **Problem:** The phase checklist asks for Lighthouse ≥ 80 on `/` and one shop page. Mobile performance on the shop page is 73. This is recorded and deferred to 11.3, and BUILDPLAN only requires ≥ 80 for the home page.
- **Fix:** Track it in 11.3. One option is rendering the cover `<img>`/preload from the prerendered shell so the LCP image does not wait for the streamed part.

### [Low] The search box keeps the old text after the search chip is removed
- **Where:** `apps/web/src/components/search/search-bar.tsx` (`<Input ... defaultValue={state.q ?? ''}>`)
- **Problem:** Removing the "“fade”" chip or using "Clear all" is a client navigation. React does not update an uncontrolled input when `defaultValue` changes, so the old text stays in the box. Pressing Search then adds the old `q` back.
- **Fix:** Add `key={state.q ?? ''}` to the `<form>` or the `<Input>`.

### [Low] Favourites page: removing the last card on a later page leaves a blank grid
- **Where:** `apps/web/src/components/account/favourites-grid.tsx` (the empty state only handles `meta.total === 0`)
- **Problem:** On `?page=2`, removing the only card there gives `data: []` while `total > 0`. The page then shows an empty `<ul>` plus pagination, with no message.
- **Fix:** When `data.length === 0 && meta.total > 0`, show "This page is empty" with a link to page 1 (as `/shops` does with `PageNotFound`), or move back one page.

### [Low] Some tests the spec lists are missing or weak
- **Where:** `apps/api/src/modules/shops/public-search.db.test.ts`, `apps/web/src/lib/shop-metadata.test.ts`
- **Problem:**
  - `openNow` is tested only at repository level (`open-now.db.test.ts:61`), never as `GET /shops?openNow=true` over HTTP.
  - The relevance sort test only checks `meta.sort === 'relevance'` (line 154-156), not the order of the results.
  - The spec's `missing shop calls notFound` metadata test is missing. The file tests only the pure `shopMetadata()` function.
- **Fix:** Add a Supertest case for `openNow=true`. Add an order assertion for relevance (an exact name match ranks above a fuzzy one). Add a `generateMetadata` test with a mocked `getShop` that returns `null`.

### [Low] Small accessibility and token notes
- **Where:**
  - `apps/web/src/components/shop/shop-hero.tsx` (the `#reviews` rating link has no `min-h-11`, so it is under 44 px)
  - `apps/web/src/components/shop/reviews-section.tsx` (`<RatingStars avg={r.rating} count={1}>`)
  - `apps/web/src/components/shop/open-status.tsx` (`text-success` used as text on the page background)
- **Problem:**
  - The rating link's touch target is too small.
  - Each single review reads to screen readers as "Rated 5.0 out of 5 from 1 review".
  - `#15803D` on the dark `--background` `#0C0A09` is about 3.9:1, below 4.5:1. That pair is not in the checked §5 table, which lists success as a background with white text. Light mode is about 4.8:1 and passes, and dark mode has no switch yet.
- **Fix:**
  - Add `inline-flex min-h-11 items-center` to the rating link.
  - Give `RatingStars` a per-review label such as "Rated 5 out of 5".
  - For dark mode, use `text-foreground` with the Clock icon, or add a lighter dark-mode success text token through the design system.

## Good practices worth keeping
- One public-visibility rule (`publicShopWhere` / `PUBLIC_WHERE`) is used by search, profile, reviews and favourites. Non-public shops get the same 404 as unknown ones, so the API never reveals that a pending shop exists.
- The TypeScript open-status and the SQL open-now check run the same fixture table (`@barber/shared/open-status-cases`), including the time zone and closing-time edge cases.
- The favourites cap is enforced inside a transaction that locks the user row, so concurrent adds cannot go past the limit. The table-driven 401/403 test covers all four routes.

## Fixes after review

None needed: no Critical or High findings. The Medium and Low findings are carried to MEMORY.md *Known issues*.
