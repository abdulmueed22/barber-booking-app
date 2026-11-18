# Phase 04 — Public browsing and search — Specification

| Field | Value |
|---|---|
| Phase | 04 — Public browsing and search (BUILDPLAN Phase 4, P1) |
| Status | Implemented  <!-- Draft → Approved → Implemented → Reviewed --> |
| Milestone | — (M2 completes at the end of Phase 6) |
| Author | Claude (phase-spec skill) |
| Created | 2026-11-18 |
| Approved | 2026-11-18 (human: Q3, Q4, Q6 yes as proposed; Q10 Claude runs Lighthouse in Chrome) |
| Base commit | `2d11ffd` |

> Drafted while the Phase 3 review ran in parallel (human decision, 2026-11-18). That review ended **PASS WITH NOTES**
> with no code changes (`docs/reviews/phase-03-review.md`), so no contract used here changed. Its lessons are applied
> below: role tests cover every route, and every form that skips React Hook Form says so in this spec.

## 1. Goal

A guest or customer opens `/`, picks a city and a service, and lands on `/shops`. There they search by name, area or
city, filter by service, price, rating and open now, and sort by rating, price or distance. Every filter lives in the
URL, so a results page can be shared. Each approved shop has a server-rendered profile at `/shops/[slug]` with photos,
services and prices, staff, hours with an open/closed-now flag, a map, reviews and a sticky **Book now**. Customers can
also see results on a map, search "near me", and save favourite shops. Only `approved` shops are ever public.

## 2. Scope

| Task | Title | Pri | Needs | In scope? |
|---|---|---|---|---|
| 4.1 | `GET /shops` (approved only): search name/city/area (trigram), filters category, price range, min rating, open now; sort rating/price/distance; pagination. Also `GET /shops/cities` | P1 | 3.9 | ✅ |
| 4.2 | `GET /shops/:slug` public profile (services, staff, hours, photos, rating, open now) + `GET /shops/:id/reviews` | P1 | 4.1 | ✅ (reviews list added, §6 question 6) |
| 4.3 | Home page `/`: hero search (city + service), top-rated shops, how it works, become-a-partner CTA; public header link and footer | P1 | 4.1 | ✅ |
| 4.4 | `/shops` results page: filter sidebar (sheet on mobile), shop cards, pagination, URL-synced filters | P1 | 4.1 | ✅ |
| 4.5 | `/shops/[slug]` page: gallery, about, services & prices, staff, hours with open/closed now, Leaflet map, reviews, sticky **Book now**; `generateMetadata` | P1 | 4.2 | ✅ (adds a `/book/[shopSlug]` placeholder, §6 question 2) |
| 4.6 | Map view of results + "near me" (browser location, radius 2/5/10 km, Haversine in SQL) | P2 | 4.4 | ✅ (the SQL distance itself is built in 4.1) |
| 4.7 | Favourites: API + heart button + `/account/favourites` | P2 | 4.5 | ✅ |

No task is deferred. Every *Needs* points to Phase 3 or to this phase.

**Out of scope for this phase:**
- Slots and the booking flow (Phase 5). **Book now** links to `/book/[shopSlug]`, which shows a placeholder until 5.4
- Writing, replying to and reporting reviews (Phase 7). This phase only lists visible reviews, read-only
- A preview of a pending shop's public page for its owner. Non-approved shops are 404 for everyone (§6 question 7)
- Admin-managed cities (9.7). The city list comes from approved shops
- `sitemap.xml` and `robots.txt` (11.2). This phase only sets per-page metadata
- Chatbot (Phase 10) and static pages (11.4). The footer only links to pages that exist
- On-demand cache revalidation when a barber edits a shop. Public pages may be a few minutes stale (§6 question 4)
- PostGIS. Distance is plain Haversine SQL on `shops.lat/lng` (no new extension)

## 3. Prerequisites

- MEMORY.md: Phase 3 Review ✅ (PASS WITH NOTES, 2026-11-18; its Medium and Low notes are in *Known issues* and touch
  no Phase 4 code). 1.4 ✅ (the seed has
  6 approved shops in Lahore and Karachi, 1 pending shop, reviews, and 3 favourites for `customer@demo.com`)
- No new accounts or API keys. OSM tiles and Leaflet are already used (3.3). The open geocoder question from Phase 3
  (Nominatim answers 403 from this machine) does not block this phase: "near me" uses the browser's own location. Cloudinary is only needed to see real
  photos; seed shops use placeholder URLs
- No new environment variables. No database migration: all tables, the trigram index on `shops.name` and
  `favourites` exist since Phase 1
- No new npm dependencies. New shadcn components: `pagination`, `toggle-group`, `native-select`
- Next.js 16 runs with `cacheComponents: true`. Before writing pages, read these files under
  `node_modules/next/dist/docs/01-app/03-api-reference/` (`apps/web/AGENTS.md`): `01-directives/use-cache.md`,
  `04-functions/cacheLife.md`, `04-functions/connection.md`, and the *With Cache Components* section of
  `03-file-conventions/dynamic-routes.md`

## 4. Task specifications

### Shared contracts (built in 4.1, extended by each task)

**Public visibility rule** (`apps/api/src/modules/shops/public-repository.ts`, helper `publicShopWhere`): a shop is
public when `shops.status = 'approved'` **and** its owner has `users.is_active = true` (§6 question 3). Every public
query, the favourites list and the reviews list use this one helper. Anything else answers 404 `NOT_FOUND` with the
message "Shop not found", the same answer as an unknown slug, so the API never reveals that a pending shop exists.

**Bookable service:** `services.is_active = true` and at least one active staff member offers it (`staff_services`
joined to `staff.is_active = true`). Price filters, "from" prices, card categories and the profile's services use
only bookable services, so the public site never shows a service nobody can do.

**Open now** (ARCHITECTURE §7, NFR-14). A shop is open at instant `t` when, in the shop's `timezone`:
1. the `shop_hours` row for the local weekday has `is_closed = false` and `opens_at <= local time < closes_at`, and
2. no shop-wide `time_off` row (`staff_id IS NULL`) has `starts_at <= t < ends_at`.

Staff time off does not close the shop. Two implementations exist and both run one shared fixture table of cases:
- **SQL**, for lists and the `openNow` filter, in `public-repository.ts`. `(:now AT TIME ZONE s.timezone)` gives the
  local time and `extract(dow …)` the weekday (0 = Sunday, as stored). `:now` is a parameter (default `new Date()`)
  so tests can pin it
- **TypeScript**, for the profile, in `packages/shared/src/time/open-status.ts`. It is pure and uses
  `Intl.DateTimeFormat` with `timeZone`, so it needs no new dependency:

```ts
type OpenStatus =
  | { isOpen: true; closesAt: string }                      // 'HH:mm' local, today
  | { isOpen: false; reason: 'closed_today' | 'before_open' | 'after_close' | 'time_off';
      next: { weekday: number; opensAt: string } | null };  // next opening within 7 days, null if none
function openStatus(hours: ShopHoursDay[], closures: ShopClosure[], timezone: string, now: Date): OpenStatus
```

`next` skips closed weekdays and days where a closure covers the whole opening window.

**Distance** (Haversine in km, SQL; built in 4.1, used by 4.6):

```sql
6371 * 2 * asin(sqrt(
  power(sin(radians(s.lat - :lat) / 2), 2)
  + cos(radians(:lat)) * cos(radians(s.lat)) * power(sin(radians(s.lng - :lng) / 2), 2)))
```

With `radiusKm`, a bounding box runs first (`lat BETWEEN :lat ± r/111.32`, `lng BETWEEN :lng ± r/(111.32·cos(lat))`),
then the exact distance filter. Shops with a null `lat` or `lng` are left out whenever `lat`/`lng` are sent.

**Error codes** added to `ERROR_CODES` in `packages/shared/src/api.ts`:

| Code | Status | When |
|---|---|---|
| `FAVOURITE_LIMIT` | 409 | A customer with 200 favourites adds one more (4.7) |

Unknown or non-public shops use the existing `NOT_FOUND`.

**Shared Zod schemas** (new file `packages/shared/src/schemas/public.ts`, exported from `index.ts`):

```ts
SHOP_SORTS  = ['relevance', 'rating', 'price_asc', 'price_desc', 'distance'] as const
RADIUS_KM   = [2, 5, 10] as const
MIN_RATINGS = [3, 3.5, 4, 4.5] as const
SHOP_SEARCH_DEFAULT_LIMIT = 12; SHOP_MAP_LIMIT = 50

shopSearchQuerySchema = z.object({
  q:         z.string().trim().min(2).max(100).optional(),          // name, area or city
  city:      z.string().trim().min(2).max(80).optional(),           // exact, case-insensitive
  category:  slugSchema.optional(),                                  // categories.slug
  minPrice:  z.coerce.number().int().min(0).max(1_000_000).optional(),
  maxPrice:  z.coerce.number().int().min(0).max(1_000_000).optional(),
  minRating: z.coerce.number().refine((v) => MIN_RATINGS.includes(v)).optional(),
  openNow:   z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  lat:       latitudeSchema.optional(),
  lng:       longitudeSchema.optional(),
  radiusKm:  z.coerce.number().refine((v) => RADIUS_KM.includes(v)).optional(),
  sort:      z.enum(SHOP_SORTS).optional(),
  page:      z.coerce.number().int().min(1).max(500).default(1),
  limit:     z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(SHOP_SEARCH_DEFAULT_LIMIT),
}).strict()
// refines, each with a field path for error details:
//   lat and lng together; radiusKm needs lat/lng; sort=distance needs lat/lng; sort=relevance needs q;
//   minPrice <= maxPrice
// effective sort when absent: 'distance' with lat/lng, else 'relevance' with q, else 'rating'

shopSlugParamsSchema  = z.object({ slug: slugSchema }).strict()
shopIdParamsSchema    = z.object({ id: uuidSchema }).strict()
favouriteParamsSchema = z.object({ shopId: uuidSchema }).strict()
```

The web app reads `searchParams` with the same schema (4.4: invalid values are dropped, never shown as errors).
`paramsToSearchQuery` and `searchQueryToParams` in `apps/web/src/lib/shop-search.ts` convert both ways and drop
defaults (`page=1`, `limit=12`, empty values), so URLs stay short and canonical.

**Shared response types** (new file `packages/shared/src/types/public.ts`). Public ids and owner data are never
returned.

```ts
type ShopCard = { id; slug; name; city: string | null; area: string | null; coverUrl: string | null;
  logoUrl: string | null; avgRating: number; reviewCount: number;
  minPrice: number | null;        // lowest bookable service price (within `category` when filtered)
  isOpenNow: boolean; distanceKm: number | null; lat: number | null; lng: number | null;
  categories: string[] }          // category names of bookable services, by categories.sort_order
type ShopSearchResponse = { data: ShopCard[]; meta: { page; limit; total; sort: ShopSort } }
type CityOption = { city: string; shopCount: number }
type ShopClosure = { startsAt: string; endsAt: string; reason: string | null }   // shop-wide time off
type PublicService = { id; name; description: string | null; durationMin; price; categoryId: string | null;
  categoryName: string | null; staffIds: string[] }
type PublicStaff = { id; name; photoUrl: string | null; serviceIds: string[] }
type PublicShop = { id; slug; name; description: string | null; phone: string | null; address: string | null;
  city: string | null; area: string | null; lat: number | null; lng: number | null; logoUrl: string | null;
  coverUrl: string | null; avgRating: number; reviewCount: number; timezone: string; isOpenNow: boolean;
  hours: ShopHoursDay[];                   // 7 rows, weekday 0–6
  closures: ShopClosure[];                 // shop-wide time off overlapping the next 14 days, by startsAt
  photos: { id: string; url: string }[];   // not hidden, by sort_order
  services: PublicService[];               // bookable, by category sort_order, then service sort_order
  staff: PublicStaff[] }                   // active, owner first, then by name
type PublicReview = { id; rating: number; comment: string | null; authorName: string;   // "Ali H."
  createdAt: string; barberReply: string | null; barberRepliedAt: string | null }
```

**Module layout.** Public routes live in the existing `modules/shops`, in files separate from the owner side:
`public-routes.ts`, `public-controller.ts`, `public-service.ts`, `public-repository.ts`. Favourites get their own
`modules/favourites`. `app.ts` mounts `v1.use('/shops', publicShopRoutes())` and
`v1.use('/favourites', favouriteRoutes())`.

**Caching headers.** Public `GET /shops*` responses send `Cache-Control: public, max-age=60`. Favourites routes send
`no-store` through the existing `noStore` middleware. Public routes use **no** rate limiter. Server components call
Express from the single Next.js server IP, so a per-IP limit would throttle every visitor at once (§6 question 9).

**Web caching pattern (cacheComponents).** CI runs `npm run build` with no API running, so no public page may call
the API while prerendering:
- Server fetchers live in `apps/web/src/lib/public-api.ts`. Each starts with `'use cache'`, calls
  `cacheLife('minutes')` (revalidate 1 min, expire 1 h) and `cacheTag(...)` (`shops`, `shop:<slug>`, `cities`), then
  calls `apiFetch`, which goes straight to `API_URL` on the server. A fetcher returns `null` on 404 and **throws** on
  any other failure, so a failure is never cached
- Every component that calls a fetcher sits inside `<Suspense>` and first reads runtime data: `params`,
  `searchParams`, or `await connection()` on the home page. Prerendering stops there, so the static shell (header,
  hero, headings, footer) is built at build time and the data streams in at request time
- A section that may fail on its own (home top-rated, profile reviews) catches the error and renders an inline error
  with a retry link. A failing main fetch on `/shops` or `/shops/[slug]` goes to that route's `error.tsx`
- User-dependent client data (favourite hearts) uses TanStack Query in `lib/queries/favourites.ts`, never the cached
  server fetchers

**Shared web components** (`apps/web/src/components/shop/`): `ShopCard`, `ShopCardSkeleton`, `RatingStars`,
`OpenBadge`, and `FavouriteButton` (4.7, rendered inside `ShopCard`). `components/map/shop-map.tsx` is a read-only
Leaflet map reused by 4.5 and 4.6. `ShopCard` must not import server-only modules, because `/account/favourites`
renders it on the client. New display helpers in `lib/format.ts`: `formatRating(avg, count)` ("4.6" or "New") and
`formatDistance(km)` ("850 m", "2.4 km").

---

### Task 4.1 — `GET /shops` search and filters (+ `GET /shops/cities`)

**Requirements:** BUILDPLAN 4.1 · FR-SHOP-02 (only approved shops in search) · FR-SRCH-01, FR-SRCH-02, FR-SRCH-03
(distance) · NFR-05, NFR-06 (search < 500 ms) · ARCHITECTURE §5, §7

**What to build:** one public search endpoint that combines free-text search, filters, sorting and pagination in one
SQL query plus a count, and a small endpoint for the home page's city list.

**Files to create or change:**
- `apps/api/src/modules/shops/public-{routes,controller,service,repository}.ts`, `public-search.db.test.ts`,
  `open-now.db.test.ts`
- `packages/shared/src/schemas/public.ts` (+ `public.test.ts`), `types/public.ts`, `time/open-status.ts`
  (+ `open-status.test.ts`), `time/open-status.cases.ts` (shared fixture table), `index.ts`
- `apps/api/src/app.ts` (mount `/shops`)
- `apps/api/src/test/shops.ts`: helpers `approveShop(shopId)` and `createPublicShop(overrides)` (a barber, a complete
  shop, approved in the DB)

**Database:** none. Uses `shops_status_city_idx` and `shops_name_trgm_idx`. At 5,000 shops the `q` filter over name,
area and city scans one small table, well inside 500 ms. No index is added on `area` (§6 question 11).

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `GET /api/v1/shops` | Public: guest, customer, barber, admin (no auth middleware) | query `shopSearchQuerySchema` | 200 `ShopSearchResponse` | 400 VALIDATION_ERROR |
| `GET /api/v1/shops/cities` | Public | — | 200 `{ data: CityOption[] }` | — |

No role gets 403, because these are public read routes (SRS §6 "Shops (public)"). Tests still call them as every role
to prove the answer is identical and never contains private fields.

**Business rules:**
1. Only public shops (visibility rule). Pending, rejected and suspended shops, and shops of deactivated owners, never
   appear
2. `q`: a shop matches when `name ILIKE '%q%'`, `area ILIKE '%q%'`, `city ILIKE '%q%'`, or
   `word_similarity(q, name) > 0.4`. `%`, `_` and `\` in `q` are escaped. The relevance score is
   `greatest(word_similarity(q, name), similarity(q, coalesce(area, '')), similarity(q, coalesce(city, '')))`
3. `city`: `lower(city) = lower(:city)`
4. `category`: the shop has at least one bookable service whose category has that slug. An unknown slug gives an
   empty result, not an error
5. `minPrice` / `maxPrice`: the shop has at least one bookable service (in `category`, when given) priced inside the
   range, both ends inclusive
6. `minRating`: `avg_rating >= minRating`
7. `openNow=true` applies the SQL open-now rule. `openNow=false` means no filter
8. `lat` + `lng`: every card gets `distanceKm`. With `radiusKm`, only shops inside the radius are returned
9. Sorts, each with the tie-breakers `review_count DESC, name ASC, id ASC` so pages never overlap:
   `rating` → `avg_rating DESC`; `price_asc` → `min_price ASC NULLS LAST`; `price_desc` → `min_price DESC NULLS LAST`;
   `distance` → `distance ASC`; `relevance` → score `DESC`, then `avg_rating DESC`
10. `minPrice` on the card is the lowest bookable service price, within `category` when one is given
11. `total` comes from a second `count(*)` with the same filters. A `page` past the last one returns `data: []` with
    the real `total`
12. Cities: `city, count(*)` over public shops, `GROUP BY city ORDER BY count DESC, city ASC`, null cities left out
13. Explicit `select` columns only. `owner_id`, `*_public_id`, `phone`, `reject_reason` and `indexed_at` are never
    selected for search

**Edge cases:** an approved shop with no bookable service still appears with `minPrice: null`, and price and category
filters leave it out. A rating of 0 with 0 reviews sorts last under `rating`. A `q` of only symbols, such as `"%%"`,
is valid and matches literally. A shop whose shop-wide time off covers now has `isOpenNow: false`.

**Tests:**
- Unit (`open-status.test.ts`, runs every row of `open-status.cases.ts`): `open inside hours`; `closed before
  opening`; `closed at exactly closes_at`; `closed weekday`; `shop time off closes it`; `staff time off does not`;
  `uses shop time zone not server zone` (19:30 UTC is 00:30 the next day in Asia/Karachi); `next opening skips closed
  Sunday`; `next is null when every day is closed`
- Unit (`public.test.ts`): `lat without lng is rejected`; `distance sort needs coordinates`; `relevance needs q`;
  `minPrice above maxPrice is rejected`; `unknown minRating is rejected`; `limit above 50 is rejected`;
  `unknown key is rejected`
- API (`public-search.db.test.ts`): `lists only approved shops`; `hides shop of deactivated owner`; `pending rejected
  and suspended never appear`; `q matches name area and city`; `q is case insensitive and escapes percent`; `typo
  still matches by trigram` ("fade studo" finds "Fade Studio"); `city filter is exact`; `category filter uses bookable
  services only` (an inactive service and a service with no active staff do not count); `price range is inclusive`;
  `minPrice and category combine on the same service`; `minRating filters`; `rating sort with stable tie breakers`;
  `price_asc puts shops without price last`; `distance sort and radius 2 km`; `distance is null without coordinates`;
  `radius excludes shops without coordinates`; `pagination meta and no overlap between pages`; `page beyond last
  returns empty data with total`; `400 for invalid query with field details`; `same body for guest customer barber
  and admin`; `never returns phone owner id or public ids`; `cities lists approved cities with counts`
- API (`open-now.db.test.ts`): `sql open now matches the TypeScript cases` (the fixture table run through SQL with a
  pinned `now`)
- Performance (`public-search.db.test.ts`, skipped unless `PERF=1`): with 5,000 approved shops, a combined `q` +
  `category` + `openNow` + `minRating` query answers in < 500 ms (NFR-06)

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: API tests per filter (q, city, category, price, rating, open now, radius) and per sort
- [ ] Non-public shops never appear in any response
- [ ] The TypeScript and SQL open-now agree on every fixture case
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 4.2 — `GET /shops/:slug` public profile (+ reviews list)

**Requirements:** BUILDPLAN 4.2 · FR-SHOP-02, FR-SHOP-08 · FR-REV (read only) · NFR-05, NFR-14 · SRS §6
`GET /shops/:slug`, `GET /shops/:id/reviews`

**What to build:** the full public profile of one approved shop, and a paginated list of its visible reviews.

**Files to create or change:**
- `apps/api/src/modules/shops/public-*.ts` (extend), `public-profile.db.test.ts`, `author-name.ts`
  (+ `author-name.test.ts`)
- `packages/shared/src/types/public.ts` (extend)

**Database:** none.

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `GET /api/v1/shops/:slug` | Public | params `shopSlugParamsSchema` | 200 `PublicShop` | 404 NOT_FOUND (unknown, non-public or malformed slug) |
| `GET /api/v1/shops/:id/reviews` | Public | params `shopIdParamsSchema`, query `paginationQuerySchema` (default limit 10) | 200 `Paginated<PublicReview>` | 400 VALIDATION_ERROR (bad page or limit), 404 NOT_FOUND (unknown, non-public or malformed id) |

Route order in `public-routes.ts`: `/cities` before `/:slug`. `/:id/reviews` has two segments, so it never clashes.
A malformed slug or id answers 404, not 400, because to a visitor it is just a page that does not exist.

**Business rules:**
1. The visibility rule comes first. A non-public shop gets 404 with the same body as an unknown slug
2. `hours`: all 7 rows by weekday. `closures`: shop-wide time off with `ends_at > now()` and
   `starts_at < now() + 14 days`, by `starts_at`. Staff time off is never public
3. `photos`: `is_hidden = false`, by `sort_order`
4. `services`: bookable only, with `staffIds` limited to active staff
5. `staff`: active only. The owner's row (`user_id` set) comes first, then by name. Staff with no bookable service are
   still listed
6. `isOpenNow`: computed with the TypeScript `openStatus` at request time. The page recomputes it on the client
7. At most five queries (shop, hours and closures, photos, services with staff ids, staff with service ids), no N+1.
   The response takes under 300 ms on seed data (NFR-05)
8. Reviews: `is_hidden = false`, newest first (`created_at DESC, id DESC`). `authorName` is the first word of
   `users.name` plus the first letter of the last word and a dot ("Ali Hassan" → "Ali H."). A one-word name stays as
   it is. The customer's id, email, phone and full name are never returned
9. Both routes send `Cache-Control: public, max-age=60`

**Edge cases:** an approved shop with no photos, services or reviews returns empty arrays. A slug with uppercase
letters is malformed and answers 404, because slugs are stored lowercase. A shop whose owner is deactivated answers 404.

**Tests:**
- Unit (`author-name.test.ts`): `two words give first name and initial`; `one word stays`; `extra spaces are trimmed`;
  `urdu script name keeps first word and initial`
- API (`public-profile.db.test.ts`): `returns approved shop with hours photos services and staff`; `404 for pending
  shop`; `404 for rejected and suspended`; `404 for deactivated owner`; `404 for unknown slug`; `404 for malformed
  slug`; `hidden photos are left out`; `inactive and unstaffed services are left out`; `inactive staff are left out
  and owner is first`; `closures list only shop time off in the next 14 days`; `is open now uses shop time zone`;
  `never returns public ids owner id or staff time off`; `reviews are newest first and skip hidden`; `reviews author
  name is shortened`; `reviews paginate with meta`; `reviews 404 for non public shop`; `reviews 404 for malformed id`;
  `same body for every role`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: pending and suspended shops return 404 (tests)
- [ ] No private field (owner id, public ids, customer details, staff time off) appears in any response
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 4.3 — Home page `/`

**Requirements:** BUILDPLAN 4.3 · SRS §3.1 Home · NFR-08 (Lighthouse ≥ 80), NFR-09 · ARCHITECTURE §12 ·
ui-ux-pro-max *Marketplace / Directory* landing pattern (search-first hero, categories, featured listings, trust,
partner CTA)

**What to build:** the real home page in place of the Phase 0 setup check, plus a nav link and a footer in the public
layout.

**Files to create or change:**
- `apps/web/src/app/(public)/page.tsx` (rewrite)
- `components/home/{hero-search,category-links,top-rated-shops,how-it-works,partner-cta}.tsx`
  (+ `hero-search.test.tsx`, `top-rated-shops.test.tsx`)
- `components/layout/site-header.tsx` (add a "Find a barber" link to `/shops`), `components/layout/site-footer.tsx`,
  `app/(public)/layout.tsx` (add the footer)
- `components/shop/{shop-card,shop-card-skeleton,rating-stars,open-badge}.tsx` (+ `shop-card.test.tsx`)
- `lib/public-api.ts` (`getTopRatedShops`, `getCities`, `getCategories`), `lib/format.ts` (+ tests)
- Delete `components/health-status.tsx`, its test and `lib/queries/health.ts` if nothing else uses them. The API
  health route stays
- `npx shadcn add native-select`

**Database / API:** nothing new. Uses `GET /shops?sort=rating&limit=6`, `GET /shops/cities` and `GET /categories`.

**UI:**
- Server Component page. `metadata`: title "Book a barber near you" (the root template adds the site name),
  description "Find top-rated barbershops in your city, see prices and open hours, and book a time slot online.",
  and `openGraph` with the same text
- **Hero** (`bg-primary text-primary-foreground`, full width, `py-16 sm:py-24`): an `h1` in Playfair, "Your next
  great haircut, booked in a minute", and a subline in `text-primary-foreground/80`. Under it, `<HeroSearch>` is a
  **plain HTML GET form** (`action="/shops"`), so it works before JavaScript loads. Its fields:
  - "City": a native select with "All cities" (empty value), then each `CityOption` as "Lahore (3)"
  - "Service": a native select with "Any service", then each category by `slug`
  - a brand **Search** button (`bg-brand text-brand-foreground`, lucide `Search`)

  Labels are visible, in `text-sm` above the fields. The fields stack at 360 px and sit in one row from 768 px.
  `/shops` treats empty params as absent. The options load inside `<Suspense>`. The fallback renders the same form
  with only the "All" options, so the form never jumps
- **Browse by service** (`CategoryLinks`): a wrapping row of chip links to `/shops?category=<slug>`, `rounded-full
  border`, 44 px tall. Icons: lucide `Scissors` (haircut), `Brush` (beard), `Sparkles` (facial), `Palette` (colour),
  `Tag` (fallback). Chips wrap and never clip (ui-ux-pro-max *Chip collection reflow*)
- **Top-rated barbershops** (`TopRatedShops`, an async server component inside `<Suspense>` with 3
  `ShopCardSkeleton`s): awaits `connection()`, then `getTopRatedShops()`. The grid has 1 column, 2 from 640 px and 3
  from 1024 px. A "See all shops" link goes to `/shops?sort=rating`. Empty: "No shops are listed yet. Check back
  soon." Error: an inline `Alert`, "We couldn't load shops right now.", with a "Try again" link to `/`. No carousel,
  so there is no auto-rotation to manage
- **How it works**: three numbered steps, in a row from 768 px and stacked below, each with a lucide icon in a
  `bg-muted` circle: `Search` "Find a shop", `CalendarCheck` "Pick a time", `Scissors` "Show up and relax"
- **Partner CTA** (`bg-secondary text-secondary-foreground`, a `rounded-xl` card in the container): "Own a
  barbershop?", "List your shop for free and take bookings online.", and a "Become a partner" button to
  `/register?role=barber` (the register form already reads `role`)
- **Footer** (`SiteFooter`, server): wordmark, "Find a barber" (`/shops`), "Become a partner"
  (`/register?role=barber`), "Log in", and `© <year> Barber Booking` with the year fixed at build time. `border-t`,
  `text-muted-foreground`, links with hover and focus rings
- **`ShopCard`** (an `article`):
  - cover at 16:9 (`aspect-video`), `next/image` with `cloudinaryImageUrl(url, 640)`,
    `sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw"` and `alt="<name> cover photo"`. Without a cover,
    a `bg-muted` box with a centred lucide `Scissors` (`aria-hidden`)
  - a 40 px round logo over the cover's bottom-left corner, when there is one
  - the name as an `h3` in Playfair, linked to `/shops/<slug>`. The link stretches over the card
    (`after:absolute after:inset-0`), so the whole card is clickable, and the heart (4.7) sits above it with `z-10`
  - area and city with lucide `MapPin`; `RatingStars`; `OpenBadge`; "From PKR 800" in `tabular-nums` (hidden when
    `minPrice` is null); "2.4 km away" when `distanceKm` is set
  - `shadow-sm`, `hover:shadow-md`, `transition-shadow duration-200`, `motion-reduce:transition-none`, a
    `focus-within` ring
- **`OpenBadge`**: open is `bg-success text-success-foreground` with lucide `Clock` and "Open now"; closed is
  `bg-cancelled text-cancelled-foreground` with "Closed". The label is always text, never colour alone
- **`RatingStars`**: one brand `Star` icon, "4.6" and "(23 reviews)", or "New" with no reviews. The wrapper has
  `aria-label="Rated 4.6 out of 5 from 23 reviews"` and the visible text is `aria-hidden`

**Edge cases:** with the API down, the hero and static sections still render, the top-rated section shows its inline
error, and the selects show only the "All" options. With no approved shops, top-rated shows the empty state and the
city select has only "All cities".

**Tests:**
- UI (`hero-search.test.tsx`): `form submits to /shops with GET`; `city and service selects have visible labels`;
  `fallback form keeps the same fields`
- UI (`shop-card.test.tsx`): `links to the shop profile`; `shows New when there are no reviews`; `hides from price
  when null`; `open badge has text label`; `cover falls back to icon without image`; `rating has accessible label`
- UI (`top-rated-shops.test.tsx`, fetcher mocked): `renders six cards`; `shows empty state`; `shows inline error`
- Unit (`format.test.ts`): `formatRating shows New for zero reviews`; `formatDistance uses metres below 1 km`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: the page is server-rendered (with JavaScript off, the HTML of `/` contains the hero and
      the shop names), and Lighthouse scores ≥ 80 on a production build (manual, §6 question 10)
- [ ] `npm run build` passes in CI without the API running
- [ ] Works at 360, 768, 1024 and 1440 px. Every target is ≥ 44 px and focus rings are visible
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 4.4 — `/shops` results page

**Requirements:** BUILDPLAN 4.4 · FR-SRCH-01, FR-SRCH-02 · SRS §3.1 `/shops` · NFR-06, NFR-10 · ARCHITECTURE §12 ·
ui-ux-pro-max *Deep linking*, *No results*, *Chip collection reflow*, *Mobile keyboards*

**What to build:** a server-rendered results page whose whole state is the URL query. It has a search box, a filter
panel (sidebar on desktop, sheet on mobile), sort, active-filter chips, cards and link-based pagination.

**Files to create or change:**
- `apps/web/src/app/(public)/shops/{page,loading,error}.tsx`
- `components/search/{search-bar,filter-panel,filter-sheet,sort-select,active-filters,results-header,
  results-pagination,no-results}.tsx` (+ `filter-panel.test.tsx`, `active-filters.test.tsx`,
  `results-pagination.test.tsx`)
- `lib/shop-search.ts` (+ `shop-search.test.ts`), `lib/public-api.ts` (`searchShops`)
- `npx shadcn add pagination`

**URL contract.** The page and every control read and write only these keys: `q`, `city`, `category`, `minPrice`,
`maxPrice`, `minRating`, `openNow`, `lat`, `lng`, `radiusKm`, `sort`, `page`, and `view` (4.6). Parsing is forgiving.
`paramsToSearchQuery` checks each field on its own and drops any value that fails. It also drops a value whose refine
fails, so `sort=distance` without coordinates falls back to the default sort. A hand-edited URL never shows a
validation error. Changing any filter resets `page`.

**UI:**
- Server Component page. `searchParams` is read inside `<Suspense>` (cacheComponents). The fallback is the
  `loading.tsx` skeleton (a heading bar and 6 `ShopCardSkeleton`s), so nothing jumps when results arrive
- `generateMetadata`: the title follows the filters ("Barbershops in Lahore", "Haircut in Karachi", "Search: fade";
  default "Find a barber"). Description: "Compare prices, ratings and open hours, then book online." It sets
  `robots: { index: false }` when any filter other than `city` or `category` is set, so filter permutations are not
  indexed
- Layout (container `max-w-6xl`):
  - `SearchBar` on top: a GET form to `/shops` with the input "Search by shop, area or city" (`type="search"`,
    `enterKeyHint="search"`). It keeps the other current filters as hidden inputs. The submit button has lucide
    `Search`, with visible text "Search" from 640 px and an `aria-label` below that
  - From 1024 px, two columns: `FilterPanel` in a sticky 280 px left column (`top-20`) and the results on the right
  - Below 1024 px the panel is hidden. A "Filters" button (lucide `SlidersHorizontal`, with a badge counting active
    filters) opens `FilterSheet`, a shadcn `Sheet` with `side="bottom"` below 640 px and `left` otherwise, max height
    85dvh, scrollable
- `FilterPanel` (client; `useRouter`, `useSearchParams`, `usePathname`). It writes with
  `router.push(url, { scroll: false })` inside `startTransition` and dims the result grid with `aria-busy` while the
  transition is pending. Filters:
  - **Service**: radio group, "All services" plus each category (from `getCategories`, passed down as props)
  - **Price (PKR)**: "Min" and "Max" inputs with `inputMode="numeric"`, applied on blur or Enter. If min is above max,
    "Min must be less than Max" shows under the pair (`role="alert"`) and the URL does not change
  - **Rating**: radio group "Any", "3+", "3.5+", "4+", "4.5+", each with a brand star icon
  - **Open now**: a shadcn `Switch` labelled "Open now"
  - **City**: a native select of `CityOption`s, with "All cities"

  The panel is not a submitted form, so it deliberately skips React Hook Form (ARCHITECTURE §12 form rule). Each
  value is checked with the matching field of `shopSearchQuerySchema`, and the price error sits under the inputs
  with `aria-invalid` and `aria-describedby`. The search bar and the hero search are plain GET forms for the same
  reason. On desktop each change applies at once. In the sheet, changes stay in local state until the sticky "Show results"
  button (full width, brand) applies them. "Clear all" resets. Closing the sheet without applying discards the
  changes. Focus returns to the "Filters" button
- `ResultsHeader`: an `h1` "Barbershops" (plus " in <city>" when set) and a count in `aria-live="polite"`: "24 shops
  found" or "1 shop found". `SortSelect` on the right is a native select labelled "Sort by" with "Best match" (only
  with `q`), "Top rated", "Price: low to high", "Price: high to low", and "Nearest" (only with coordinates, 4.6)
- `ActiveFilters`: a wrapping row of chips (`flex-wrap`), one per active filter ("Haircut", "PKR 500–1,500", "4+
  stars", "Open now", "Lahore", "“fade”", "Within 5 km of you"). Each chip is a button with lucide `X` and
  `aria-label="Remove filter: Haircut"`. A "Clear all" button follows
- Results grid of `ShopCard`s: 1 column, 2 from 640 px, still 2 beside the sidebar from 1024 px, 3 from 1280 px
- `ResultsPagination`: shadcn `Pagination` with real `<a href>` links built by `searchQueryToParams`, so pages are
  crawlable, work without JavaScript and keep the back button working. Previous, Next and page numbers with ellipsis
  (first, last, current ± 1). Hidden when there is one page. `aria-current="page"` on the current page. Targets are
  ≥ 44 px
- `NoResults`: lucide `SearchX`, "No barbershops match your search", and suggestions that each remove the most
  limiting filter ("Remove ‘Open now’", "Search all of Lahore", "Clear all filters"). Never a bare "0 results"
- Past the last page: "This page doesn't exist", with a link to page 1
- `error.tsx` (client): "We couldn't load shops right now." with "Try again" (`reset()`). The search bar stays visible
- At 360 px: the search bar is full width, "Filters" and sort share one row, the cards are one column, and there is
  no horizontal scroll

**Edge cases:** `?q=a` (one character) is dropped, and the page shows all shops. An unknown `category` slug gives the
no-results state with "Clear all filters". `minPrice=2000&maxPrice=500` drops both. A `q` longer than 100 characters
is dropped. The back button after a filter change restores the earlier results, because the URL is the state.

**Tests:**
- Unit (`shop-search.test.ts`): `round trips every key`; `drops defaults page 1 and limit 12`; `drops invalid values
  one by one`; `drops distance sort without coordinates`; `changing a filter resets page`; `builds page links that
  keep filters`
- UI (`filter-panel.test.tsx`, router mocked): `selecting a service pushes category and resets page`; `price applies
  on blur`; `min above max shows error and does not push`; `open now switch pushes openNow=true`; `sheet applies only
  on show results`; `sheet close discards changes`
- UI (`active-filters.test.tsx`): `renders a chip per filter`; `removing a chip drops only that key`; `chips have
  remove labels`
- UI (`results-pagination.test.tsx`): `hidden for one page`; `marks current page`; `shows ellipsis for many pages`;
  `links keep the filters`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: filters are reflected in the URL, and a copied URL shows the same results
- [ ] Loading skeleton, no-results state with suggestions, and error state exist
- [ ] Pagination works without JavaScript. Works at 360, 768, 1024 and 1440 px
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 4.5 — `/shops/[slug]` profile page

**Requirements:** BUILDPLAN 4.5 · FR-SHOP-08 · SRS §3.1 `/shops/[slug]` · NFR-08, NFR-09, NFR-14 ·
ARCHITECTURE §9 (Cloudinary transforms), §12

**What to build:** the public shop page, server-rendered with metadata and Open Graph tags, plus a placeholder booking
page so **Book now** has a target until 5.4.

**Files to create or change:**
- `apps/web/src/app/(public)/shops/[slug]/{page,loading,error,not-found}.tsx`
- `components/shop/{shop-hero,photo-gallery,photo-lightbox,services-list,staff-list,hours-table,open-status,
  shop-location,reviews-section,book-now-bar}.tsx` (+ `photo-gallery.test.tsx`, `services-list.test.tsx`,
  `hours-table.test.tsx`, `open-status.test.tsx`, `reviews-section.test.tsx`, `shop-metadata.test.ts`)
- `components/map/shop-map.tsx` (client) and `shop-map-inner.tsx` (Leaflet, loaded with `next/dynamic`, `ssr: false`)
- `lib/public-api.ts` (`getShop(slug)`, `getShopReviews(id, page)`)
- `apps/web/src/app/(customer)/book/[shopSlug]/page.tsx`: a placeholder with `ComingSoon builtIn="5.4"`. The proxy
  already limits `/book` to customers
- `/barber/shop` page: when the shop is approved, show a "View public page" link to `/shops/<slug>` (§6 question 7)

**UI:**
- `generateMetadata({ params })` calls the same cached `getShop(slug)`, so there is one fetch per request. Title: the
  shop name. Description: the first 155 characters of the description, or "<name> in <area>, <city>. See services,
  prices and open hours, and book online." `openGraph`: `{ title, description, type: 'website', images: [the cover,
  or the first photo, through cloudinaryImageUrl(url, 1200)] }`. `alternates.canonical`: `/shops/<slug>`. A missing
  shop calls `notFound()`
- The page body sits inside `<Suspense>`, because `params` are runtime data. `null` from `getShop` calls `notFound()`,
  which renders `not-found.tsx`: "This shop isn't available", with a link to `/shops`
- **Hero** (`ShopHero`): the cover at 21:9 from 1024 px and 16:9 below (`next/image`, `priority`, `sizes="100vw"`,
  `cloudinaryImageUrl(url, 1600)`), or a `bg-primary` band without a cover. Below it: the 64 px logo, the name as an
  `h1` in Playfair, area and city, `RatingStars` linking to `#reviews`, `OpenStatus`, and the phone as a `tel:` link
  (lucide `Phone`)
- Section nav from 768 px: in-page links (Services, Staff, Hours, Location, Reviews) under the hero, sticky below the
  header, `aria-label="Shop sections"`. Each section is a `section` with an `h2` and an `id`, and uses
  `scroll-margin-top` so its heading is not hidden under sticky bars (ui-ux-pro-max *Sticky navigation*)
- From 1024 px, two columns: main (about, photos, services, staff, reviews) and a 340 px aside (hours, location, the
  desktop **Book now** card). One column below
- **About**: the description with line breaks kept (`whitespace-pre-line`). Left out when empty
- **Photo gallery** (`PhotoGallery`, client): square thumbnails (`w=400` transform, lazy), 2 columns at 360 px, 3 from
  640 px, 4 from 1024 px. Each thumbnail is a `button`, "Open photo 3 of 8". `PhotoLightbox` is a shadcn `Dialog` with
  the image at `w=1600`, Previous and Next buttons, arrow keys, Escape to close, and a counter "3 / 8"
  (`aria-live="polite"`). Focus returns to the thumbnail. Hidden when there are no photos. No autoplay
- **Services** (`ServicesList`): grouped by category with an `h3` per group, in category order, and "Other" last for
  services with no category. Each row shows the name, the description (muted, clamped to 2 lines with a "More"
  toggle when longer), the duration (`formatDuration`, "45 min") and the price ("PKR 1,200", `tabular-nums`,
  right-aligned). Each row has a small "Book" link to `/book/<slug>?services=<id>`, which 5.4 reads. Empty: "This
  shop hasn't listed services yet."
- **Staff** (`StaffList`): cards with a 48 px round photo (`next/image`, initials from `initials()` as fallback), the
  name, and service names joined ("Haircut, Beard trim"). Hidden when the only staff member is the owner
- **Hours** (`HoursTable`): a `table` from Monday to Sunday (`WEEK_ORDER`) with `formatTimeOfDay`, and "Closed" on
  closed days. Today's row is bold with a "Today" label, set on the client after mount. Upcoming closures follow
  ("Closed 25 Dec 2026, 10:00 am – 8:00 pm · Eid"), in the shop time zone with date-fns-tz and the format
  `DD MMM YYYY, h:mm a` (ARCHITECTURE §12)
- **`OpenStatus`** (client): the first render uses the server's `isOpenNow`, so the server HTML and the first client
  render match. After mount it computes `openStatus(hours, closures, timezone, new Date())` and repeats every 60 s.
  It shows "Open now · closes 8:00 pm" (`text-success`, lucide `Clock`) or "Closed · opens Mon 10:00 am"
  (`text-muted-foreground`). The text is always there
- **Location** (`ShopLocation`): the full address, a "Get directions" link
  (`https://www.openstreetmap.org/directions?to=<lat>,<lng>`, `target="_blank"`, `rel="noopener noreferrer"`, lucide
  `ExternalLink`, sr-only "(opens in a new tab)"), and `ShopMap`: 240 px tall, one brand pin (the same `divIcon` style
  as `location-picker-map.tsx`), zoom 15, `scrollWheelZoom={false}` so it does not capture page scrolling,
  `aria-label="Map showing <name>"`, OSM attribution, and a skeleton while Leaflet loads. Hidden when lat or lng is
  null
- **Reviews** (`ReviewsSection`, `id="reviews"`, an async server component in its own `<Suspense>`): a summary line
  ("4.6 out of 5 · 23 reviews"), then up to 10 reviews. Each shows the author name, `RatingStars`, the date
  (`DD MMM YYYY`), the comment, and any shop reply in an indented `bg-muted rounded-lg` block headed "Reply from the
  shop". "Show more reviews" links to `?reviewsPage=2#reviews` (read from `searchParams`, so it works without
  JavaScript). Empty: "No reviews yet." On error, an inline alert with a retry link, and the rest of the page keeps
  working
- **Book now**: on desktop, a card in the aside ("Book an appointment" and a brand **Book now** button to
  `/book/<slug>`). Below 1024 px, a fixed bottom bar (`BookNowBar`: `bg-card border-t shadow-md`, safe-area padding
  `pb-[env(safe-area-inset-bottom)]`) with the "from" price and the brand **Book now** button (≥ 44 px). The page gets
  matching bottom padding so the bar never covers content. It shows for every visitor. The proxy sends guests to log
  in and back again (`next`)
- The heart button (4.7) sits next to the name
- `loading.tsx`: a hero skeleton with the cover's aspect ratio reserved, and two section skeletons. `error.tsx`: "We
  couldn't load this shop." with "Try again"

**Edge cases:** HTML in a description shows as text (React escapes it). A shop with no cover and no photos has no OG
image, so the root metadata applies. With one photo, the lightbox has no Previous or Next. A closure over several days
shows its start and end dates. A time zone other than Karachi displays correctly, although v1 shops all use Karachi.

**Tests:**
- Unit (`shop-metadata.test.ts`, fetcher mocked): `metadata uses shop name description and cover`; `metadata falls
  back to area and city description`; `missing shop calls notFound`
- UI (`photo-gallery.test.tsx`): `opens lightbox on thumbnail click`; `arrow keys move between photos`; `escape closes
  and returns focus`; `single photo has no previous or next`
- UI (`services-list.test.tsx`): `groups by category with other last`; `shows duration and price`; `empty message`
- UI (`hours-table.test.tsx`): `lists monday first and marks closed days`; `shows closures in shop time zone`
- UI (`open-status.test.tsx`, fake timers): `first render uses server value`; `updates after mount`; `shows next
  opening when closed`
- UI (`reviews-section.test.tsx`): `shows reply block`; `show more links to next page`; `empty and error states`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: `generateMetadata` sets the title, description and OG image (unit test, plus
      view-source of `/shops/fade-studio` shows the `<title>`, description meta and `og:image`)
- [ ] An unknown or pending slug shows the not-found page with HTTP 404
- [ ] Book now is visible at every width and never covers content. `/book/<slug>` shows the placeholder to customers
- [ ] Works at 360, 768, 1024 and 1440 px. `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 4.6 — Map view of results + near me (P2)

**Requirements:** BUILDPLAN 4.6 · FR-SRCH-03, FR-SRCH-04 · ARCHITECTURE §2 (Leaflet + OSM)

**What to build:** a list/map toggle on `/shops` and a "Near me" control that uses the browser location, a 2, 5 or 10
km radius, and distance sort. The SQL distance and radius come from 4.1.

**Files to create or change:**
- `components/search/{view-toggle,near-me-control}.tsx` (+ `near-me-control.test.tsx`, `view-toggle.test.tsx`)
- `components/map/results-map.tsx` (client) and `results-map-inner.tsx` (Leaflet, `ssr: false`)
- `app/(public)/shops/page.tsx`, `lib/shop-search.ts` (`view`, `lat`, `lng`, `radiusKm`)
- `npx shadcn add toggle-group`

**API:** nothing new. Map view requests `limit=50` (`SHOP_MAP_LIMIT`).

**Business rules:**
1. `view=map` shows a map instead of the card grid, for the same filters. In map view the page size is 50 and
   pagination still works. The results header says "Showing 50 of 120 on the map" when there are more
2. "Near me" calls `navigator.geolocation.getCurrentPosition` (`enableHighAccuracy: false`, `timeout: 10000`,
   `maximumAge: 300000`) only when the user clicks it, never on page load
3. Coordinates are rounded to **3 decimals** (about 110 m) before they go into the URL (§6 question 5), together with
   `radiusKm=5` and `sort=distance`
4. With coordinates set, a radius select (2, 5, 10 km) appears next to the button, and "Nearest" appears in the sort
   select. The chip "Within 5 km of you" removes `lat`, `lng`, `radiusKm` and a distance sort
5. Errors: permission denied shows "Location is turned off. Allow location for this site, or search by city."
   (`role="status"`). Unavailable or timed out shows "We couldn't find your location. Try again or search by city."
   Without a geolocation API the button is not rendered

**UI:**
- `ViewToggle`: a single-choice shadcn `ToggleGroup` with "List" (lucide `List`) and "Map" (lucide `Map`), visible
  labels. It writes `view=map` or removes `view`. It sits next to the sort select
- `NearMeControl`: an outline button with lucide `LocateFixed` and "Near me". While waiting it shows a spinner and
  "Finding you…" (`aria-live`)
- `ResultsMap`: height `min(70dvh, 640px)`. It fits the bounds of all markers (40 px padding). With coordinates set it
  centres on the user and draws the radius circle (`border-brand`, low-opacity fill). Each shop is a brand pin with a
  `Popup` holding a compact card: name (linked to the profile), rating, "From PKR …", open badge and distance. Markers
  are keyboard-focusable (Leaflet's `keyboard` default). A visually hidden list of the same shops follows the map, so
  screen-reader and keyboard users get the results without it. `scrollWheelZoom={false}`. A skeleton shows while it
  loads. Results without coordinates are counted as "2 shops not on the map"
- At 360 px the map is full width and the toggle stays visible above it

**Edge cases:** if the user moves after using near me, the URL keeps the old point until they click again; there is no
location watch. Zero results in the radius gives the no-results state with "Search within 10 km" or "Remove ‘Within
2 km of you’". Desktop browsers without GPS use the browser's network location, which is good enough for 2 km and up.

**Tests:**
- UI (`near-me-control.test.tsx`, `navigator.geolocation` mocked): `pushes rounded coordinates radius 5 and distance
  sort`; `permission denied shows message`; `timeout shows retry message`; `hidden without geolocation`; `radius select
  changes radiusKm`
- UI (`view-toggle.test.tsx`): `map sets view=map`; `list removes view`
- API: covered by 4.1 (`distance sort and radius 2 km`, `distance is null without coordinates`, `radius excludes shops
  without coordinates`)

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: the list/map toggle works and distance sort works (API test, plus a manual check with the
      seed: near Gulberg, Lahore, a 5 km radius lists Fade Studio first)
- [ ] Location is requested only after a click, and the URL holds rounded coordinates
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 4.7 — Favourites (P2)

**Requirements:** BUILDPLAN 4.7 · FR-SRCH-05 · SRS §3.2 `/account/favourites`, §6 `GET, POST, DELETE
/favourites/:shopId` · NFR-02

**What to build:** a customer-only favourites API, a heart toggle on cards and on the profile, and the favourites page.

**Files to create or change:**
- `apps/api/src/modules/favourites/{routes,controller,service,repository}.ts`, `favourites.db.test.ts`
- `apps/api/src/app.ts` (mount `/favourites`), `packages/shared/src/api.ts` (`FAVOURITE_LIMIT`)
- `apps/web/src/lib/queries/favourites.ts` (`useFavouriteIds`, `useToggleFavourite`, `useFavourites(page)`)
- `components/shop/favourite-button.tsx` (+ `favourite-button.test.tsx`)
- `app/(customer)/account/favourites/{page,loading}.tsx`, `components/account/favourites-grid.tsx`
  (+ `favourites-grid.test.tsx`)
- `components/layout/user-menu.tsx`: add "Favourites" (lucide `Heart`) to the customer links

**Database:** none. `favourites` has the primary key `(customer_id, shop_id)` and `favourites_shop_id_idx`.

**API contract** (every route: `authenticate` + `authorize('customer')` + `noStore`):

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `GET /api/v1/favourites` | customer (own) | query `paginationQuerySchema` (default limit 12) | 200 `Paginated<ShopCard>`, newest saved first | 400, 401, 403 FORBIDDEN (barber, admin) |
| `GET /api/v1/favourites/ids` | customer (own) | — | 200 `{ data: string[] }` (ids of public shops only) | 401, 403 (barber, admin) |
| `POST /api/v1/favourites/:shopId` | customer (own) | params `favouriteParamsSchema` | 204, also when already saved | 400 (malformed id), 401, 403 (barber, admin), 404 NOT_FOUND (unknown or non-public shop), 409 FAVOURITE_LIMIT |
| `DELETE /api/v1/favourites/:shopId` | customer (own) | params `favouriteParamsSchema` | 204, also when not saved | 400, 401, 403 (barber, admin) |

`/ids` is registered before `/:shopId`.

**Business rules:**
1. The customer is always `req.user.id`. No route takes a customer id, so a customer can only read and change their
   own favourites. This is the ownership check, tested with two customers
2. Add: the shop must be public, else 404. The insert uses `ON CONFLICT DO NOTHING`. Before inserting, a count of 200
   or more gives 409 `FAVOURITE_LIMIT`, "You can save up to 200 shops". An already-saved shop is 204 even at the limit
3. Delete works for any shop id, public or not, so a customer can always remove a shop that was suspended later
4. List and ids include only shops that are public now. A favourite of a suspended shop stays in the table and comes
   back if the shop is approved again. List cards use the same `ShopCard` query as search (`distanceKm: null`),
   ordered by `favourites.created_at DESC, shop_id`

**UI:**
- `FavouriteButton` (client; props `shopId`, `shopName`, `variant: 'card' | 'inline'`): a 44 px round button with
  lucide `Heart`, filled (`fill-brand text-brand`) when saved and outlined otherwise. It has `aria-pressed` and
  `aria-label` "Save <name> to favourites" or "Remove <name> from favourites". It uses `useMe()`:
  - guest: the click goes to `/login?next=<current path>`, with no API call
  - customer: toggles with an optimistic update of the `['favourites', 'ids']` query. On error it rolls back and shows
    a `sonner` toast, "Couldn't update favourites. Try again." A 409 shows the limit message
  - barber or admin: not rendered
  - while `useMe` or the ids query is pending, it renders disabled and outlined at the same size, so nothing shifts
  - disabled while its own mutation is pending, so a double click sends one request
- On `ShopCard` the button sits top-right over the cover (`absolute top-2 right-2 z-10`, a `bg-card/90` circle with
  `shadow-sm`), above the stretched link. On the profile it sits next to the name (`variant="inline"`), with the text
  "Save" or "Saved" from 640 px
- `/account/favourites` (client page in the customer area; the proxy enforces the role): metadata title "Favourite
  shops" with `robots: noindex`. An `h1` "Favourite shops", a grid of `ShopCard`s, and pagination with `?page=`.
  Removing a heart removes the card after the request succeeds (200 ms fade, none with reduced motion) and shows an
  "Undo" toast that saves it again. Empty: lucide `Heart`, "No favourites yet", "Tap the heart on any shop to save it
  here.", and a "Find a barber" button to `/shops`. Loading: 6 skeleton cards. Error: an alert with "Try again"
  (`refetch`)

**Edge cases:** if the access token expires during a toggle, `apiFetch` refreshes once and retries (Phase 2). If a
saved shop is suspended, it disappears from the list and the ids, and DELETE still works.

**Tests:**
- API (`favourites.db.test.ts`): `customer adds and lists a favourite`; `add twice is 204 and stores one row`;
  `delete is idempotent`; `ids lists only public shops`; `list hides suspended shop but keeps row`; `404 when adding
  pending shop`; `404 for unknown shop`; `400 for malformed shop id`; `409 at 200 favourites`; `already saved is 204 at
  the limit`; `401 without login`; `403 for barber`; `403 for admin`; `customer B never sees customer A's favourites`;
  `responses send no-store`; `every favourites route gives 401 to guests and 403 to barber and admin`
  (table-driven over all four `[method, path]` pairs, the pattern the Phase 3 review asked for)
- UI (`favourite-button.test.tsx`): `guest is sent to login with next`; `customer toggles with aria-pressed`; `rolls
  back and toasts on error`; `not rendered for barber`; `disabled while loading keeps size`
- UI (`favourites-grid.test.tsx`): `renders saved shops`; `empty state links to shops`; `remove then undo`; `error
  state retries`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: add and remove persist (API tests, and the heart keeps its state after a page reload)
- [ ] 403 tests for barber and admin, and an isolation test between two customers
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

## 5. Implementation order

1. **4.1** first: the shared schemas and types, the visibility rule, both open-now versions and the distance SQL are
   used by everything else
2. **4.2**: the profile and reviews endpoints reuse 4.1's helpers
3. **4.3**: `ShopCard`, `public-api.ts`, the caching pattern, the header link and the footer. It is the first page that
   must pass `next build` without the API, so the pattern is proven before the larger pages
4. **4.4**: the results page, reusing `ShopCard`
5. **4.5**: the profile page and the `/book/[shopSlug]` placeholder
6. **4.6**: map view and near me, on top of 4.4
7. **4.7**: the favourites API, then the heart on `ShopCard` and the profile, then `/account/favourites`

One commit per task in BUILDPLAN order: `feat(<area>): 4.x <short title>` (areas `shops`, `web`, `favourites`).

## 6. Risks and open questions

| # | Question or risk | Proposed answer | Needs human? |
|---|---|---|---|
| 1 | This spec was written while the Phase 3 review was still running | Resolved: the review passed with no code changes, so nothing here changed | No |
| 2 | **Book now** points to `/book/[shopSlug]`, which 5.4 builds | Add a `ComingSoon builtIn="5.4"` placeholder now, like the other placeholders | No |
| 3 | Should shops of a deactivated owner disappear from public pages? Admin user management is Phase 9 | Yes. The visibility rule also needs `users.is_active = true`. One join, and Phase 9 need not suspend shops by hand | Approved: yes |
| 4 | Next.js caches public pages (`cacheLife('minutes')`), so a barber's edit can take a few minutes to show | Accept for v1. On-demand revalidation needs a secret-protected Next.js endpoint called from Express. Phase 11 can add it if needed | Approved: yes |
| 5 | "Near me" puts coordinates in a shareable URL | Round to 3 decimals (about 110 m), and only after a click. Precise enough for a 2 km radius, not for a home address | No |
| 6 | BUILDPLAN 4.5 shows a reviews list, but the reviews module is Phase 7 | Add the read-only `GET /shops/:id/reviews` (SRS §6) in 4.2. Writing, replying and reporting stay in Phase 7. Seed reviews make the list real now | Approved: yes |
| 7 | A barber cannot preview their pending shop's public page | Not in v1: non-public shops are 404 for everyone. Approved shops get a "View public page" link in `/barber/shop` | No |
| 8 | Unlimited favourites would make `/favourites/ids` large | Cap at 200 per customer (409 `FAVOURITE_LIMIT`) | No |
| 9 | Server components call Express from one IP, so a per-IP rate limit on public reads would throttle everyone | No rate limit on public `GET /shops*` in v1. The queries are cheap and Next.js caches them. Phase 12 can add a limit keyed on the forwarded client IP | No |
| 10 | Lighthouse cannot run in CI, and a local `next build` fails unless `NODE_ENV=production` is set (Phase 3 note) | Check by hand on a production build (`NODE_ENV=production npm run build -w @barber/web`, then `start`) with Chrome DevTools Lighthouse, and record the scores in §8 | Approved: Claude runs it in Chrome |
| 11 | Free-text search over `area` and `city` has no trigram index | Fine at the SRS size of 5,000 shops. The opt-in `PERF=1` test checks < 500 ms. Add indexes only if it fails | No |
| 12 | The SRS does not define how the price filter works | A shop matches when at least one bookable service (in the chosen category) is in the range. Price sort uses the lowest such price | No |
| 13 | Reviewer names are public | Show "First L." only, never full names or contact details | No |
| 14 | Map view shows at most 50 shops per page | Accept. The header says how many are shown, and pagination still works | No |

## 7. Phase verification checklist

- [ ] Every in-scope task meets its acceptance criteria
- [ ] BUILDPLAN *Definition of done* holds for every task (Zod, role checks, 403 tests for favourites, loading, empty
      and error states, 360 px)
- [ ] `npm run build` passes in CI with no API running
- [ ] Live check with the seed: `/` → pick Lahore and Haircut → `/shops?city=Lahore&category=haircut` → filter open
      now and 4+ → paste the URL in a new tab and get the same results → open Fade Studio → gallery, services, hours,
      map and reviews → Book now (a guest goes to log in, a customer sees the placeholder) → save it as
      `customer@demo.com` → `/account/favourites` lists it. The pending "Model Town Barbers" never appears and its
      slug is 404
- [ ] Near me tested in a real browser, allowing and denying location. Lighthouse ≥ 80 on `/` and one shop page
      (§6 question 10)
- [ ] Pages checked at 360, 768, 1024 and 1440 px, in light and dark mode
- [ ] MEMORY.md tracker, pipeline and session log updated
- [ ] No secrets committed. No new environment variables

## 8. Implementation notes

Deviations from this spec, with reasons. Commits: `ff2face` (4.1), `9b6873b` (4.2), `97f0cb9` (4.3),
`ac33ec0` (4.4), `600bb14` (4.5), `6c5ce73` (4.6), `08c6053` (4.7), then `f274ea0` (image loading for
Lighthouse) and `82cc241` (header fits at 360 px).

**Behaviour**
- **Not-found pages return HTTP 200, not 404 (4.5 acceptance).** `cacheComponents` streams the prerendered
  shell before the page reads `params`, so a request-time `notFound()` renders the not-found UI with
  `<meta name="robots" content="noindex">` and keeps status 200 (Next 16 docs, `loading.md` *Status codes*).
  The API still answers 404. A real 404 would need a slug lookup in `proxy.ts` on every shop request, an extra
  API call per page. Left for 11.2 (SEO) if wanted. ARCHITECTURE §12 records it
- Moving focus from Min to Max applies a valid Min on its own (blur rule). Only an invalid pair is held back
- The footer year is a fixed `2026`: `new Date()` in a prerendered server component is not allowed under
  Cache Components, and a client clock would mean hydration noise for one number
- The favourites page removes a card once the delete succeeds and shows an Undo toast; there is no 200 ms fade
  (the list re-renders from the refetch)
- `/shops` metadata also drops indexing for `sort`, `page > 1` and `view=map`, not only for non-city/category
  filters, so only canonical city/category lists get indexed

**Structure**
- Spec 4.1 put the performance test inside `public-search.db.test.ts`; it is its own file
  `public-search-perf.db.test.ts` (it inserts 5,000 shops and needs its own setup and teardown). Ran once with
  `PERF=1`: passed (< 500 ms)
- The 4.2 route and service code shipped in the 4.1 commit, because both live in the same `public-*` files.
  The 4.2 commit adds the profile tests
- The Phase 0 health widget (`health-status.tsx`, its test, `lib/queries/health.ts`) was deleted with `git rm`
  during 4.3, and the staged deletion went out with the 4.1 commit. So the 4.1 commit alone does not typecheck
  the web app (its home page still imported the widget); 4.3 fixes it. Not rewritten, since history is linear
  and every later commit is green
- `book-now-bar.tsx` is `book-now.tsx` (it holds the desktop card and the mobile bar). The profile also has
  `profile-loading.tsx` (shared by `loading.tsx` and the page's Suspense fallback), and `/shops` has
  `shops-loading.tsx` for the same reason
- `initials()` moved from the client-only `user-menu.tsx` to `lib/format.ts` (server components cannot call a
  function exported from a `'use client'` module); `user-menu.tsx` re-exports it
- `useIsMobile(breakpoint = 1024)` now takes a breakpoint; the filter sheet asks for 640 (bottom sheet on phones)
- New `useMinute()` hook (`useSyncExternalStore`, `null` on the server) drives the client-side open status and
  the "Today" row, so the server HTML and the first client render always match
- `@barber/shared` gained a subpath export `./open-status-cases`, so the API's SQL test runs the same fixture
  table as the TypeScript unit test without shipping it from the main entry
- `ShopCard` takes an `action` slot; pages pass `FavouriteButton` into it, so the card itself stays free of
  client hooks
- The results-map popup says "Rating 4.6" instead of a star glyph (no text symbols as icons, CLAUDE.md §5); the
  radius circle uses `stroke-brand fill-brand` classes because SVG attributes cannot read CSS variables

**Tests**
- The `TopRatedShops` error test uses a swappable fetcher instead of `vi.fn().mockRejectedValue`, which vitest
  reported as an unhandled rejection although the component catches it
- The first full run after 4.1 had three web auth tests time out at 55 s while DB tests ran in parallel; they
  pass alone and in later full runs (machine load, not a code change)

**Lighthouse (§6 Q10, run by Claude with Lighthouse 12.6 headless Chrome on a production build, API in dev
mode, seed data)**

| Page | Mobile perf | Desktop perf | Accessibility | Best practices | SEO |
|---|---|---|---|---|---|
| `/` | 85 | 99 | 100 | 96 | 100 |
| `/shops/fade-studio` | 73 | 96 | 100 | 96 | 91 |
| `/shops?city=Lahore` | 71 | 93 | 100 | 96 | 91 |

- 4.3 *Done when* (home ≥ 80) is met on mobile and desktop. NFR-08 for the **shop page on mobile** is not
  met (73). Its LCP is the cover image, which arrives in the streamed part of the page (after the
  prerendered shell) and comes from `res.cloudinary.com`; under Lighthouse's simulated slow 4G the resource
  load delay is about 2 s. Already done to improve it: a Cloudinary `next/image` loader (no Next.js optimizer
  round trip), `loading="eager"` + `fetchPriority="high"` on the cover and the first two result cards
  (`priority` is deprecated in Next 16), Leaflet only loaded near the viewport, and a preconnect to Cloudinary.
  Mobile shop page went from 48 to 73. Logged in MEMORY *Known issues* for 11.3
- SEO 91 on the shop and results pages: Lighthouse flags "no meta description" because Next streams metadata
  for non-bot user agents. Crawlers (bot user agents) get it in the initial `<head>`; `curl` of
  `/shops/fade-studio` shows the description, canonical and `og:*` tags
- Best practices 96 everywhere: the guest's `GET /auth/me` answers 401, which the browser logs as a console
  error (Phase 2 behaviour, not new)
- Next 16 `images.loader: 'custom'` + `loaderFile: src/lib/cloudinary-loader.ts`; `cloudinaryImageUrl()` stays
  for explicit widths and the loader replaces its width with each srcset width

**Checked live (dev and production builds)**
- Home, `/shops` with filters, URL sharing, no-results and past-the-last-page states, profile page (gallery,
  services, staff, hours with Today, closures, map, reviews with replies), `/book/<slug>` redirects a guest to
  `/login?next=/book/fade-studio`, map view with all three Lahore pins, distance search (Fade Studio first at
  0.98 km), pending `model-town-barbers` shows the not-found UI
- 360 px (Lighthouse device emulation full-page captures) and 412 px for `/`, `/shops`, `/shops/fade-studio`;
  1280 px in Chrome. The header overflowed at 360 px and was fixed (`82cc241`)
- One hydration warning came from the favourite button (server rendered it disabled, the client sometimes had
  the user cached); fixed by showing the loading state until hydration. A second warning in Chrome was
  `fdprocessedid`, added by a browser extension, not by the app

**Not checked (need a human or a logged-in browser session)**
- Favourites in the browser as `customer@demo.com` (save, reload keeps the heart, `/account/favourites`, Undo).
  The API and component tests cover it; Claude did not type the demo password into a browser
- "Near me" with a real browser permission prompt (allow and deny). Component tests mock geolocation
- 768 and 1024 px, and dark mode (the app has no theme switch yet; tokens exist for `.dark`)

