# Phase 07 — Reviews — Specification

| Field | Value |
|---|---|
| Phase | 07 — Reviews (BUILDPLAN Phase 7, P1) |
| Status | Implemented  <!-- Draft → Approved → Implemented → Reviewed --> |
| Milestone | — (M3 is reached at the end of Phase 9) |
| Author | Claude (phase-spec skill) |
| Created | 2026-11-23 |
| Approved | 2026-11-23 (human: "spec approved") |
| Base commit | `94e6f96` |

> Drafted while Phase 6 waits for its review (human decision, 2026-11-23: "phase 6 is on build and after its review
> we will start building phase 7. Meanwhile your task is to create spec document of phase 7").
> The pipeline gate is waived for the **spec only**. `/build-phase 7` waits for Phase 6 `Reviewed`. Before approval,
> re-check §6 Q12: if the Phase 6 review changes a contract this spec reuses (`BookingSummary`, `BookingDetail`,
> `getOwnShop`, `lockShop`, `notOwner`, `BarberDashboard.rating`, `barber-sidebar.tsx`, `booking-card.tsx`), update
> §4 first.

## 1. Goal

A customer whose booking is `completed` writes one review for it from My bookings: 1 to 5 stars and an optional
comment. The shop's average rating and review count update in the same transaction and show on the shop page, the
search cards and the barber dashboard. The customer sees and edits their reviews at `/account/reviews` for 7 days.
The barber reads every review of their shop at `/barber/reviews` and posts one public reply per review. Any
logged-in user can report a review once, which raises its `report_count` for the admin moderation queue (Phase 9).

## 2. Scope

| Task | Title | Pri | Needs | In scope? |
|---|---|---|---|---|
| 7.1 | `POST /bookings/:id/review` (own completed booking, once), `avg_rating` / `review_count` updated in the same transaction | P1 | 6.1 | ✅ |
| 7.2 | Review form in `/account/bookings`, `/account/reviews` (edit within 7 days) | P1 | 7.1 | ✅ |
| 7.3 | Barber reply (one per review) + `/barber/reviews` page | P2 | 7.1 | ✅ |
| 7.4 | Report review (logged-in users), `report_count` | P1 | 7.1 | ✅ API and UI. The *Done when* "appears in admin moderation queue" is checked in **9.4**, which builds that queue (§6 Q9) |

No task is deferred as a whole. Every *Needs* points to Phase 6 or this phase.

**Out of scope for this phase:**
- Hiding, un-hiding and the moderation queue page (`/admin/reviews`, task 9.4). Phase 7 ships the shared
  `recalcShopRating` helper that 9.4 calls after a hide
- Photo reports (9.4 "reported reviews and photos")
- Emails and in-app notifications for a new review or reply (8.3 bell). Phase 7 adds a no-op `ReviewEvents` hook
  that Phase 8 fills, like `BookingEvents`
- Deleting a review by the customer or barber. ARCHITECTURE §7: reviews are never hard-deleted
- Review photos, helpful votes, sorting public reviews by rating
- Indexing reviews into the chatbot (Phase 10 indexes the average rating only, ARCHITECTURE §11)
- On-demand revalidation of the cached public pages (decision 2026-11-18: none in v1). A new rating shows on the shop
  page within the `cacheLife('minutes')` window (§6 Q8)
- The Playwright E2E "customer reviews" step (ARCHITECTURE §15). It is written with the `e2e/` suite in Phase 11

## 3. Prerequisites

- MEMORY.md: **Phase 6 Review must be ✅ before `/build-phase 7`** (see the note under the header)
- Already in place, no migration needed:
  - `reviews` table with `UNIQUE (booking_id)` (`one_review_per_booking`), `CHECK rating BETWEEN 1 AND 5`,
    `comment varchar(1000)`, `barber_reply varchar(1000)`, `barber_replied_at`, `is_hidden`, `report_count >= 0`,
    index `reviews_shop_created_idx (shop_id, created_at)`
  - `review_reports` with primary key `(review_id, user_id)` and `reason varchar(300)`
  - `shops.avg_rating numeric(3,2)` and `shops.review_count` with `shops_rating_range` check
  - Public `GET /api/v1/shops/:id/reviews` (Phase 4): newest first, hidden skipped, author name shortened
  - Seed: reviews, two barber replies at Fade Studio, one reported and one hidden review, ratings computed from
    non-hidden reviews; the main demo customer has one completed booking without a review
- Seed additions (task 7.2): the main demo customer gets one review created 2 days ago (still editable) and one
  created 20 days ago (locked); Fade Studio keeps at least two reviews without a reply
- Accounts or keys the human must create: **none**
- New environment variables: **none**

## 4. Task specifications

### Shared contracts (built in 7.1, extended by later tasks)

**Module.** New `apps/api/src/modules/reviews/` with `routes.ts` (customer and report routes), `barber-routes.ts`,
`controller.ts`, `barber-controller.ts`, `service.ts`, `barber-service.ts`, `repository.ts`, `rating.ts`, `rules.ts`
(pure), `events.ts`, and tests. Mounted in `apps/api/src/app.ts`:

```ts
v1.use('/bookings', bookingReviewRoutes({ events: deps.reviewEvents, now: deps.now }));  // before bookingRoutes
v1.use('/reviews', reviewRoutes({ events: deps.reviewEvents, now: deps.now }));
barber.use('/reviews', barberReviewRoutes({ events: deps.reviewEvents }));               // on the barber router
```

`bookingReviewRoutes` holds only `POST /:id/review` with its own `authenticate, authorize('customer'), noStore`, so the
Phase 5 bookings router stays unchanged. `AppDeps` gains `reviewEvents?: ReviewEvents` (default no-op).

**SRS endpoint mapping.** SRS lists `POST /bookings/:id/review`, `POST /reviews/:id/reply` and
`POST /reviews/:id/report`. The reply moves to `/barber/reviews/:id/reply` so it sits behind the barber router's role
gate like every other barber route (ARCHITECTURE §5, §6). The other two keep the SRS paths.

**Constants** (new `packages/shared/src/reviews/constants.ts`, exported from the package index):

```ts
export const REVIEW_EDIT_DAYS = 7;             // customer may edit for 7 days after created_at
export const REVIEW_COMMENT_MAX = 1000;        // matches reviews.comment varchar(1000)
export const REVIEW_REPLY_MAX = 1000;          // matches reviews.barber_reply varchar(1000)
export const REVIEW_REPLY_MIN = 2;
export const REVIEW_REPORT_DETAILS_MAX = 200;  // label + ": " + details fits review_reports.reason varchar(300)
export const REVIEW_WRITE_RATE_LIMIT = 10;     // create + edit per minute per customer
export const REVIEW_REPORT_RATE_LIMIT = 10;    // reports per minute per user
export const REVIEW_REPLY_RATE_LIMIT = 30;     // reply create + edit per minute per barber
export const REVIEW_PAGE_LIMIT = 10;           // default page size for /reviews/me and /barber/reviews
export const REVIEW_REPORT_REASONS = ['spam', 'offensive', 'fake', 'other'] as const;
export const REVIEW_REPORT_REASON_LABELS: Record<ReviewReportReason, string> = {
  spam: 'Spam or advertising', offensive: 'Offensive language', fake: 'Fake or not a real visit', other: 'Other',
};
```

**Error codes** added to `ERROR_CODES` in `packages/shared/src/api.ts` (Phase 7 block):

| Code | Status | When |
|---|---|---|
| `REVIEW_NOT_ALLOWED` | 403 | Own booking, but its status is not `completed` |
| `REVIEW_EXISTS` | 409 | The booking already has a review (pre-check, or `23505` on `one_review_per_booking`) |
| `REVIEW_EDIT_CLOSED` | 409 | Edit after `created_at + 7 days` |
| `REVIEW_HIDDEN` | 409 | Customer edits, or barber replies to, a review an admin has hidden |
| `REPLY_EXISTS` | 409 | `POST` reply when `barber_reply` is already set (use `PATCH` to edit) |
| `NO_REPLY` | 409 | `PATCH` reply when there is no reply yet |
| `ALREADY_REPORTED` | 409 | Same user reports the same review again (`23505` on `review_reports_pkey`) |

Reused: `NOT_OWNER` (booking of another customer, review of another shop), `NO_SHOP`, `FORBIDDEN`, `NOT_FOUND`,
`VALIDATION_ERROR`, `RATE_LIMITED`.

The central `errorHandler` maps a bare `23505` to 409 `CONFLICT`. The review service catches the two constraint names
itself and throws the specific `AppError`, so the client always gets `REVIEW_EXISTS` or `ALREADY_REPORTED`.

**Shared Zod schemas** (new `packages/shared/src/schemas/review.ts`):

```ts
const ratingSchema = z.coerce.number().int().min(1, 'Pick 1 to 5 stars').max(5, 'Pick 1 to 5 stars');
const commentSchema = z.string().trim().max(REVIEW_COMMENT_MAX, 'Keep it under 1000 characters')
  .transform((s) => (s === '' ? null : s));

createReviewSchema = z.object({ rating: ratingSchema, comment: commentSchema.optional() }).strict();

updateReviewSchema = z.object({ rating: ratingSchema.optional(), comment: commentSchema.nullable().optional() })
  .strict()
  .refine((v) => v.rating !== undefined || v.comment !== undefined, 'Change the rating or the comment');

reviewIdParamsSchema = z.object({ id: uuidSchema }).strict();     // malformed id → 404 (same as Phase 4 routes)

myReviewsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(REVIEW_PAGE_LIMIT),
}).strict();

barberReviewsQuerySchema = z.object({
  reply: z.enum(['all', 'unreplied', 'replied']).default('all'),
  rating: z.coerce.number().int().min(1).max(5).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(REVIEW_PAGE_LIMIT),
}).strict();

replySchema = z.object({
  reply: z.string().trim().min(REVIEW_REPLY_MIN, 'Write at least 2 characters').max(REVIEW_REPLY_MAX),
}).strict();

reportReviewSchema = z.object({
  reason: z.enum(REVIEW_REPORT_REASONS),
  details: z.string().trim().max(REVIEW_REPORT_DETAILS_MAX).optional(),
}).strict()
  .refine((v) => v.reason !== 'other' || (v.details?.length ?? 0) >= 3,
    { path: ['details'], message: 'Tell us what is wrong (at least 3 characters)' });
```

`bookingIdParamsSchema` (Phase 5) validates `POST /bookings/:id/review`.

**Response types** (new `packages/shared/src/types/review.ts`):

```ts
type ReviewShop = { id: string; slug: string; name: string; logoUrl: string | null; timezone: string };

type MyReview = {
  id: string; bookingId: string;
  rating: number; comment: string | null;
  createdAt: string; updatedAt: string;
  editableUntil: string;            // createdAt + REVIEW_EDIT_DAYS
  canEdit: boolean;                 // now < editableUntil && !isHidden
  isHidden: boolean;                // shown to the author as "Hidden by a moderator"
  barberReply: string | null; barberRepliedAt: string | null;
  shop: ReviewShop;
  visit: { startsAt: string; staffName: string; services: string[] };
};

type BookingReviewState = { id: string; rating: number; canEdit: boolean };

type BarberReview = {
  id: string; rating: number; comment: string | null;
  customerName: string;             // full name: the barber already sees it on the booking (Phase 6 decision)
  createdAt: string; updatedAt: string;
  isHidden: boolean;
  barberReply: string | null; barberRepliedAt: string | null;
  canReply: boolean;                // !isHidden && barberReply === null
  canEditReply: boolean;            // !isHidden && barberReply !== null
  visit: { bookingId: string; startsAt: string; staffName: string; services: string[] };
};

type BarberReviewsResponse = Paginated<BarberReview> & {
  summary: {
    average: number; count: number;                           // shops.avg_rating, shops.review_count
    distribution: { 1: number; 2: number; 3: number; 4: number; 5: number };   // non-hidden only
    unreplied: number;                                        // non-hidden without a reply
  };
};
```

`BookingSummary` (and so `BookingDetail`) gains two fields, computed in `toSummary`:

```ts
review: BookingReviewState | null;  // the booking's review, hidden or not
canReview: boolean;                 // status === 'completed' && review === null
```

Never returned: `customer_id`, reporter identities, `report_count` (moderation data stays for admins, §6 Q7), any
review of another shop to a barber, any review of another customer to a customer.

**Rating aggregate** (`modules/reviews/rating.ts`, repository layer). One helper, used by create, edit (when the
rating changes) and Phase 9 hide or keep:

```ts
export async function recalcShopRating(tx: DbTx, shopId: string): Promise<{ average: number; count: number }>;
```

```sql
UPDATE shops s SET
  avg_rating   = COALESCE((SELECT round(avg(rating)::numeric, 2) FROM reviews WHERE shop_id = s.id AND NOT is_hidden), 0),
  review_count = (SELECT count(*)::int FROM reviews WHERE shop_id = s.id AND NOT is_hidden),
  updated_at   = now()
WHERE s.id = :shopId
RETURNING avg_rating, review_count;
```

The caller holds the shop row lock (`lockShop(tx, shopId)` from `modules/shops/ownership.ts`) before it writes the
review. Two reviews for one shop then run one after the other, so the second recalculation always sees the first
review. The formula is the same one the seed uses, so seed data and live data agree.

**Review events** (`modules/reviews/events.ts`): `ReviewEvents = { created(r), replied(r) }` with a no-op default and
an `emitReviewSafely` wrapper that logs `{ reviewId, shopId, event }` only. Called after commit. Phase 8 (8.3 bell)
passes the real one through `AppDeps.reviewEvents`. Reports and edits emit nothing.

**Repository additions** (`reviews/repository.ts`). One select builds review rows joined to `bookings` (starts_at),
`staff` (name), the Phase 5 `serviceLines` subquery (names only), `shops` (`ReviewShop`) and `users` (name, for
barbers only). Customer lists always filter `reviews.customer_id = :userId`; barber lists always filter
`reviews.shop_id = :ownShopId`. Lists order by `created_at DESC, id DESC` and use `reviews_shop_created_idx`.

---

### Task 7.1 — Create review and rating aggregate

**Requirements:** BUILDPLAN 7.1 · FR-REV-01, FR-REV-02 · SRS API "Reviews" · ARCHITECTURE §5, §6 (ownership in
service), §7 (`one_review_per_booking`, `rating_range`), §8 ("only `completed` bookings can be reviewed") · NFR
"booking, cancellation and review writes run in transactions"

**What to build:** the create route, the rating helper, the review state on customer bookings, and the shared
contracts above.

**Files to create or change:**
- `apps/api/src/modules/reviews/` (new): `routes.ts` (`bookingReviewRoutes`, `reviewRoutes`), `controller.ts`,
  `service.ts`, `repository.ts`, `rating.ts`, `rules.ts`, `rules.test.ts`, `events.ts`,
  `create-review.db.test.ts`, `rating.db.test.ts`, `review-roles.db.test.ts`
- `apps/api/src/app.ts`: mount routes, `AppDeps.reviewEvents`
- `apps/api/src/modules/bookings/repository.ts`: left join `reviews` on `booking_id` in `selectBookings`
  (`review_id`, `review_rating`, `review_created_at`, `review_is_hidden`)
- `apps/api/src/modules/bookings/service.ts`: `toSummary` adds `review` and `canReview`
- `packages/shared/src/reviews/constants.ts`, `schemas/review.ts`, `schemas/review.test.ts`, `types/review.ts`
  (new); `types/booking.ts` (`review`, `canReview`); `api.ts` (codes); `index.ts` exports
- `apps/api/src/test/` helper `addReview(...)` if the Phase 4 test helper is not reusable as is

**Database:** none (all constraints exist since Phase 1).

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `POST /api/v1/bookings/:id/review` | customer (own booking) | params `bookingIdParamsSchema`, body `createReviewSchema` | 201 `MyReview` | 400 VALIDATION_ERROR, 401, 403 FORBIDDEN (barber, admin), 403 NOT_OWNER (another customer's booking or a walk-in), 403 REVIEW_NOT_ALLOWED (status ≠ `completed`), 404 NOT_FOUND, 409 REVIEW_EXISTS, 429 |

Per-user limiter `REVIEW_WRITE_RATE_LIMIT`/min, shared with `PATCH /reviews/:id` (7.2). `noStore` on every review route.

**Business rules:**
1. Load the booking by id with no customer filter. Unknown id → 404 "Booking not found". `customer_id ≠ req.user.id`
   (including `NULL` for a walk-in) → 403 `NOT_OWNER`. This check lives in the service (ARCHITECTURE §6)
2. Status must be `completed`, else 403 `REVIEW_NOT_ALLOWED` with `details: { status }` ("You can review a visit
   once it is completed"). BUILDPLAN asks for 403 here, not 409
3. One transaction: `lockShop(tx, booking.shop_id)`; if a review already exists for the booking → 409
   `REVIEW_EXISTS`; insert `{ booking_id, customer_id, shop_id: booking.shop_id, rating, comment }`;
   `recalcShopRating(tx, shopId)`. A `23505` on `one_review_per_booking` (parallel double submit) → 409
   `REVIEW_EXISTS`
4. `shop_id` and `customer_id` come from the booking row, never from the request
5. The shop's status does not matter: a customer of a since-suspended shop may still review (§6 Q4). The review is
   public only while the shop is public (Phase 4 rule)
6. There is no time limit after the visit (§6 Q3)
7. After commit: `emitReviewSafely(events, 'created', review)`. Logs carry review id, shop id and rating only, never
   the comment
8. `GET /bookings/me` and `GET /bookings/:id` return `review` and `canReview` on every booking. The left join adds no
   extra query

**Rules module** (`reviews/rules.ts`, pure):

```ts
export function editableUntil(createdAt: Date): Date;              // + REVIEW_EDIT_DAYS * 24 h
export function canEditReview(r: { createdAt: Date; isHidden: boolean }, now: Date): boolean;
export function canReviewBooking(b: { status: BookingStatus; hasReview: boolean }): boolean;
```

**Edge cases:** double click on Submit (second request 409, UI already closed); a `no_show` or `cancelled` booking
(403 `REVIEW_NOT_ALLOWED`); a booking completed by the barber while the customer's page is stale (works once the
status is `completed`); a comment of only spaces is stored as `NULL`; a review on a shop whose only other review is
hidden gives `review_count = 1`.

**Tests:**
- `rules.test.ts`: `editable until exactly 7 days after creation`, `not editable at 7 days plus 1 ms`,
  `hidden review is never editable`, `only completed bookings without a review can be reviewed` (table over 5
  statuses × has review)
- `review.test.ts` (shared): `rating must be an integer 1 to 5`, `comment trims and empty becomes null`,
  `comment over 1000 characters fails`, `update needs rating or comment`, `report other needs details`,
  `unknown keys are rejected`
- `create-review.db.test.ts`: `creates a review for an own completed booking and returns 201 MyReview`,
  `updates avg_rating and review_count in the same transaction`, `403 REVIEW_NOT_ALLOWED for pending, confirmed,
  cancelled and no_show` (BUILDPLAN *Done when*), `409 REVIEW_EXISTS on a second review` (BUILDPLAN *Done when*),
  `parallel double submit: one 201, one 409`, `403 NOT_OWNER for another customer's booking`, `403 NOT_OWNER for a
  walk-in booking`, `404 for an unknown booking`, `400 for rating 0, 6 and 4.5`, `400 for a 1001-character comment`,
  `shop_id comes from the booking, not the body` (extra key → 400), `GET /bookings/me shows canReview before and
  review after`, `never returns customer_id`, `event error does not fail the request`
- `rating.db.test.ts`: `recalc ignores hidden reviews`, `recalc with no visible reviews gives 0 and 0`,
  `average rounds to 2 decimals` (5, 4, 4 → 4.33), `two parallel reviews on one shop give review_count 2`
- `review-roles.db.test.ts`, table-driven over **every** Phase 7 route: 401 without a cookie; 403 for each denied
  role (create, my reviews and edit: barber and admin; barber routes: customer and admin); 403 `NOT_OWNER` for
  another owner's resource on routes that take an id; 404 for an unknown id

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: tests show not completed → 403 and second review → 409
- [ ] `avg_rating` and `review_count` change in the same transaction as the insert (tested by reading the shop after
      a forced error rolls back: no review and no rating change)
- [ ] My bookings shows `canReview` and `review` on each booking
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 7.2 — Review form, `/account/reviews` and edit within 7 days

**Requirements:** BUILDPLAN 7.2 · FR-REV-01, FR-REV-02, FR-BOOK-09 ("past tab: write review") · SRS pages
`/account/bookings`, `/account/reviews` · ARCHITECTURE §12 · CLAUDE.md §5

**What to build:** the review dialog on past bookings, the customer edit route and list route, and the
`/account/reviews` page.

**Files to create or change:**
- API: `reviews/routes.ts`, `controller.ts`, `service.ts`, `repository.ts`; `my-reviews.db.test.ts` (new)
- Seed: `apps/api/src/db/seed/bookings.ts`, `run.ts`, `bookings.test.ts` (editable and locked review of the main
  demo customer, §3)
- Web (new): `apps/web/src/app/(customer)/account/reviews/page.tsx` (metadata title "My reviews"), `loading.tsx`;
  `apps/web/src/components/review/star-rating-input.tsx`, `review-dialog.tsx`, `my-review-card.tsx`,
  `my-reviews-list.tsx`, `review-stars.tsx` (read-only 5-star row), plus tests;
  `apps/web/src/lib/queries/reviews.ts` (`useMyReviews`, `useCreateReview`, `useUpdateReview`, `reviewKeys`)
- Web (change): `components/booking/booking-card.tsx` and `booking-detail.tsx` (review action),
  `components/layout/user-menu.tsx` (+ "My reviews", lucide `Star`), `user-menu.test.tsx`

**Database:** none.

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `GET /api/v1/reviews/me` | customer | query `myReviewsQuerySchema` | 200 `Paginated<MyReview>` | 400, 401, 403 FORBIDDEN (barber, admin) |
| `PATCH /api/v1/reviews/:id` | customer (own review) | params `reviewIdParamsSchema`, body `updateReviewSchema` | 200 `MyReview` | 400, 401, 403 FORBIDDEN (barber, admin), 403 NOT_OWNER, 404, 409 REVIEW_EDIT_CLOSED, 409 REVIEW_HIDDEN, 429 |

Register `/me` before `/:id`.

**Business rules:**
1. `GET /reviews/me` returns the customer's reviews, hidden ones included, newest first, with `canEdit` computed per
   request from `now`
2. `PATCH`: load by id. Unknown → 404 "Review not found". `customer_id ≠ req.user.id` → 403 `NOT_OWNER`. Hidden →
   409 `REVIEW_HIDDEN`. `now ≥ editableUntil` → 409 `REVIEW_EDIT_CLOSED` with `details: { editableUntil }`. Order:
   ownership, hidden, window
3. One transaction: `lockShop`, update `rating` and/or `comment` and `updated_at`; `recalcShopRating` only when the
   rating changed. `comment: null` clears the comment. An edit does not extend the 7-day window and keeps the
   barber's reply (§6 Q5)
4. The rating shown on the shop page, search cards and barber dashboard is `shops.avg_rating`, which these writes
   keep current. Public pages show the new value after their cache window (§6 Q8)

**UI:**
- **Entry points.** On a past booking card and on the booking detail page:
  - `canReview` → brand button "Write a review" (lucide `Star`, `bg-brand text-brand-foreground`, h-11) opens
    `ReviewDialog` in create mode
  - `review` set → a line "Your review" with `ReviewStars` and the rating, plus a ghost "Edit review" button when
    `review.canEdit`, otherwise a link "See your review" to `/account/reviews`
  - Neither → nothing. Book again stays as built in Phase 5
- **`StarRatingInput`** (client): a `role="radiogroup"` with the visible label "Your rating", made of five native
  radio inputs styled as 44 × 44 px star buttons (lucide `Star`, filled `fill-brand text-brand` up to the chosen
  value, outline `text-muted-foreground` after). Each radio has an accessible name "1 star, Poor", "2 stars, Fair",
  "3 stars, Good", "4 stars, Very good", "5 stars, Excellent", and the chosen word shows as text next to the stars,
  so the value never depends on colour. Arrow keys move and select (native radio behaviour), visible
  `focus-visible` ring with `--ring`, hover previews the value, `motion-safe:transition-colors duration-150`. No
  default value: Submit shows the inline error "Pick 1 to 5 stars", linked with `aria-describedby`
- **`ReviewDialog`** (client, shadcn `Dialog`; full-height `Sheet` from the bottom below 640 px is not needed, the
  dialog fits at 360 px): title "Review {shop name}" in Playfair, visit date and services as a caption,
  `StarRatingInput`, `Textarea` "Comment (optional)" with helper "What went well, what could be better?" and a live
  counter "0 / 1000" (`aria-live="polite"` only when within 100 of the limit), Cancel and Submit ("Post review" or
  "Save changes"). Submit shows a spinner and disables while pending. Server field errors map to fields
  (`form-errors.ts`); `REVIEW_EXISTS`, `REVIEW_EDIT_CLOSED`, `REVIEW_HIDDEN` and `REVIEW_NOT_ALLOWED` show in a
  `FormAlert` at the top of the dialog and refresh the booking. Focus starts on the first star, Escape closes, focus
  returns to the trigger. Success: toast "Thanks for your review" (or "Review updated"), invalidate
  `['bookings', 'mine']`, the booking detail key and `['reviews', 'mine']`
- **`/account/reviews`** (server page shell, client list with TanStack Query): heading "My reviews" in Playfair,
  caption "You can edit a review for 7 days after posting it." List of `MyReviewCard` (`rounded-xl border bg-card
  shadow-sm p-4`): shop logo and linked name, visit date in the shop time zone (`tabular-nums`), `ReviewStars`,
  comment (`whitespace-pre-line`), the shop's reply in a `bg-muted` inset like `ReviewsList`, and a footer:
  "Editable until 30 Nov 2026" plus an "Edit" button when `canEdit`, otherwise "Editing closed". A hidden review
  shows a muted badge with lucide `EyeOff` and the text "Hidden by a moderator" and has no Edit button.
  Pagination with the existing `ui/pagination.tsx`, page in `?page=`
- States: `loading.tsx` with three card skeletons; empty state with lucide `MessageSquareText`, "No reviews yet",
  "After a completed visit, you can review it from My bookings." and a link to `/account/bookings?tab=past`; error
  state with `Alert` and a Retry button (`refetch`)
- 360 px: cards stack, footer buttons wrap, every target ≥ 44 px. Dark mode uses tokens only

**Edge cases:** the 7-day window closes while the dialog is open (409 → alert "Editing closed on …" and the card
refreshes); a review hidden while the customer edits (409 `REVIEW_HIDDEN`); editing only the comment keeps the
rating aggregate untouched; a deleted (inactive) shop still shows by name in My reviews.

**Tests:**
- `my-reviews.db.test.ts`: `lists own reviews newest first with shop and visit`, `includes hidden reviews with
  isHidden true`, `never lists another customer's reviews`, `paginates with total`, `edits rating and recalculates
  the shop`, `edits comment only and leaves avg_rating unchanged`, `clears the comment with null`, `409
  REVIEW_EDIT_CLOSED after 7 days` (injected `now`), `409 REVIEW_HIDDEN`, `403 NOT_OWNER for another customer's
  review`, `404 for an unknown id`, `400 for an empty body`, `barber reply survives an edit`
- `seed/bookings.test.ts`: `main demo customer has one editable and one locked review`
- Web (Testing Library): `star-rating-input.test.tsx` (`arrow keys change the value`, `each star has a name`,
  `shows the chosen word`), `review-dialog.test.tsx` (`requires a rating`, `posts rating and comment`,
  `shows REVIEW_EXISTS as an alert`, `counter shows characters used`, `edit mode prefills values`),
  `my-review-card.test.tsx` (`edit button only while editable`, `hidden badge and no edit`),
  `booking-card.test.tsx` (`write a review only when canReview`, `your review with edit when editable`)

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: after a review, the shop page shows the new average and count (checked live in Chrome
      after the cache window, and by API test on `GET /shops/:slug`)
- [ ] Edit works for 7 days and is refused after, with a clear message
- [ ] Loading, empty and error states; works at 360 px; keyboard-only review submission works
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 7.3 — Barber reply and `/barber/reviews` (P2)

**Requirements:** BUILDPLAN 7.3 · FR-REV-03 · SRS page `/barber/reviews` ("All reviews, reply, report") ·
ARCHITECTURE §5, §6 · CLAUDE.md §5

**What to build:** the barber list, reply and edit-reply routes, and the reviews page with a reply form.

**Files to create or change:**
- API (new): `reviews/barber-routes.ts`, `barber-controller.ts`, `barber-service.ts`; `barber-reviews.db.test.ts`
- Web (new): `apps/web/src/app/barber/(dashboard)/reviews/page.tsx` (metadata title "Reviews"), `loading.tsx`;
  `apps/web/src/components/barber/reviews/barber-reviews.tsx` (client, owns URL state), `rating-summary.tsx`,
  `barber-review-card.tsx`, `reply-form.tsx`, plus tests; `lib/queries/barber-reviews.ts`
- Web (change): `components/barber/barber-sidebar.tsx` (+ `{ href: '/barber/reviews', label: 'Reviews', icon:
  MessageSquareText }` after Bookings), `barber-sidebar.test.tsx`; `components/barber/dashboard/*` (the average
  rating tile links to `/barber/reviews`)

**Database:** none.

**API contract** (barber router: `authenticate, authorize('barber'), noStore`):

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `GET /api/v1/barber/reviews` | barber (own shop) | query `barberReviewsQuerySchema` | 200 `BarberReviewsResponse` | 400, 401, 403 FORBIDDEN (customer, admin), 404 NO_SHOP |
| `POST /api/v1/barber/reviews/:id/reply` | barber (own shop) | params `reviewIdParamsSchema`, body `replySchema` | 201 `BarberReview` | 400, 401, 403 FORBIDDEN (customer, admin), 403 NOT_OWNER, 404, 404 NO_SHOP, 409 REPLY_EXISTS, 409 REVIEW_HIDDEN, 429 |
| `PATCH /api/v1/barber/reviews/:id/reply` | barber (own shop) | params `reviewIdParamsSchema`, body `replySchema` | 200 `BarberReview` | 400, 401, 403 (customer, admin, NOT_OWNER), 404, 409 NO_REPLY, 409 REVIEW_HIDDEN, 429 |

Reply routes share a per-user limiter of `REVIEW_REPLY_RATE_LIMIT`/min.

**Business rules:**
1. Every handler resolves the shop with `getOwnShop` (404 `NO_SHOP`), whatever the shop status
2. Single review: load by id without a shop filter. Unknown → 404. `shop_id ≠ own shop` → 403 `NOT_OWNER`
3. List: all reviews of the own shop, hidden ones included and flagged, filters `reply` (`unreplied` =
   `barber_reply IS NULL`) and `rating` combined with `AND`. `summary` is computed over non-hidden reviews of the
   whole shop, ignoring filters, in one aggregate query
4. `POST` reply: hidden → 409 `REVIEW_HIDDEN`. Guarded update `UPDATE reviews SET barber_reply = :reply,
   barber_replied_at = now(), updated_at = now() WHERE id = :id AND shop_id = :shopId AND barber_reply IS NULL AND
   NOT is_hidden RETURNING id`. Zero rows → re-read and answer `REPLY_EXISTS` or `REVIEW_HIDDEN`. So two tabs can
   never post two replies (FR-REV-03 "one public reply per review")
5. `PATCH` reply: same guard with `barber_reply IS NOT NULL` (else `NO_REPLY`); updates the text and
   `barber_replied_at`. No delete (§6 Q6)
6. A reply never changes the rating aggregate. After a `POST` commit: `emitReviewSafely(events, 'replied', review)`
7. The reply shows publicly under the review through the existing Phase 4 `GET /shops/:id/reviews` (`barberReply`,
   `barberRepliedAt`), within the cache window
8. Reporting from this page uses the 7.4 route (barbers may report reviews of their own shop)

**UI:**
- Layout inside the barber shell: heading "Reviews" (Playfair). `RatingSummary` card: large average with one brass
  star, "from N reviews", a 5-row distribution (label "5 stars", a bar `bg-brand` on `bg-muted` with `role="img"`
  and `aria-label="5 stars: 12 reviews"`, count in `tabular-nums`), and "N without a reply"
- Filter bar: `ToggleGroup` All / Unreplied / Replied and a `NativeSelect` "Any rating / 5 stars … 1 star", state in
  the URL (`?reply=&rating=&page=`), like `/barber/bookings`
- `BarberReviewCard`: customer name, date (shop zone), `ReviewStars`, comment, visit line ("Fade with Ali · 12 Nov",
  linking to the booking sheet is not needed). Hidden reviews: muted badge `EyeOff` "Hidden by a moderator", no reply
  action. Unreplied: secondary button "Reply" expands an inline `ReplyForm` (Textarea "Your public reply", counter,
  helper "Customers and visitors see this under the review.", Cancel, "Post reply"). Replied: the reply in a
  `bg-muted` inset headed "Your reply · date" with a ghost "Edit reply" button that opens the same form prefilled.
  A `DropdownMenu` (lucide `EllipsisVertical`, `aria-label="More actions for review by {name}"`) holds "Report
  review" (7.4 dialog)
- Reply success: toast "Reply posted", optimistic update of the card, rollback and toast on error; `REPLY_EXISTS`
  refetches and shows the existing reply
- States: skeleton summary + three cards; empty (no reviews): lucide `MessageSquareText`, "No reviews yet",
  "Reviews appear here after customers complete a visit."; empty for a filter: "No reviews match these filters" and
  a "Clear filters" button; error `Alert` with Retry; `NO_SHOP` follows the Phase 3 onboarding redirect
- 360 px: summary stacks above the list, filter controls wrap, all targets ≥ 44 px

**Edge cases:** a review hidden after the page loaded (409 `REVIEW_HIDDEN`, card refetches with the badge); a
review of a deactivated staff member still lists; `rating=3&reply=unreplied` with no match shows the filter-empty
state; the summary average equals `shops.avg_rating`.

**Tests:**
- `barber-reviews.db.test.ts`: `lists only own shop reviews`, `includes hidden reviews flagged`, `filters
  unreplied and replied`, `filters by rating`, `summary counts non-hidden only and ignores filters`, `summary average
  equals shops.avg_rating`, `posts a reply and the public reviews route shows it` (BUILDPLAN *Done when*),
  `409 REPLY_EXISTS on a second post`, `parallel replies: exactly one succeeds`, `edits a reply`, `409 NO_REPLY when
  editing nothing`, `409 REVIEW_HIDDEN for a hidden review`, `403 NOT_OWNER for another shop's review`, `400 for a
  1-character reply`, `404 NO_SHOP for a barber without a shop`, `reply does not change avg_rating`, `never returns
  report_count or customer_id`
- Web: `barber-reviews.test.tsx` (`filters write to the URL`, `filter-empty state clears filters`),
  `barber-review-card.test.tsx` (`reply form posts and shows the reply`, `hidden review has no reply action`,
  `edit reply prefills`), `rating-summary.test.tsx` (`bars have text labels`), `barber-sidebar.test.tsx` (Reviews
  item active on `/barber/reviews`)

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: a posted reply shows under the review on the public shop page
- [ ] One reply per review, enforced by the guarded update (tested in parallel)
- [ ] Loading, empty and error states; works at 360 px
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 7.4 — Report review

**Requirements:** BUILDPLAN 7.4 · FR-REV-04 ("anyone logged in can report a review") · ARCHITECTURE §7
(`review_reports` keeps `report_count` honest)

**What to build:** the report route and a report dialog on the public shop page and on `/barber/reviews`.

**Files to create or change:**
- API: `reviews/routes.ts`, `controller.ts`, `service.ts`, `repository.ts`; `report-review.db.test.ts` (new)
- Web (new): `apps/web/src/components/review/report-review-dialog.tsx`, `report-review-button.tsx` (client), tests;
  `useReportReview` in `lib/queries/reviews.ts`
- Web (change): `components/shop/reviews-section.tsx` (`ReviewsList` renders `ReportReviewButton` per review; the
  server component stays cached and identical for every visitor)

**Database:** none.

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `POST /api/v1/reviews/:id/report` | any logged-in role (customer, barber, admin) | params `reviewIdParamsSchema`, body `reportReviewSchema` | 201 `{ reported: true }` | 400, 401, 403 FORBIDDEN (own review), 404 (unknown, hidden, or shop not public), 409 ALREADY_REPORTED, 429 |

No role gets 403 by role. The 403 case required by CLAUDE.md §4 is reporting one's own review. Per-user limiter
`REVIEW_REPORT_RATE_LIMIT`/min.

**Business rules:**
1. Load the review with its shop. It must be visible publicly: `NOT is_hidden`, shop `approved` and owner active
   (Phase 4 visibility). Otherwise 404 "Review not found", the same answer as an unknown id. Exception: a barber may
   report a review of their own shop whatever the shop status (they see it on `/barber/reviews`)
2. `customer_id = req.user.id` → 403 `FORBIDDEN` "You can't report your own review"
3. One transaction: insert into `review_reports { review_id, user_id, reason }` where `reason` is the label, or
   `"Label: details"` when details are given (≤ 300 chars by construction); then `UPDATE reviews SET report_count =
   report_count + 1 WHERE id = :id`. A `23505` on `review_reports_pkey` → 409 `ALREADY_REPORTED` and the count is
   unchanged
4. Reporting does not hide the review automatically (§6 Q10). Admins decide in 9.4, which lists `report_count > 0
   AND NOT is_hidden` ordered by `report_count DESC`
5. Logs carry review id and reason code only, never the reporter or the details text

**UI:**
- `ReportReviewButton` (client) on each public review card and in the barber card menu: ghost text button "Report"
  with lucide `Flag`, `aria-label="Report review by {authorName}"`, h-11. Guest → link to
  `/login?next=/shops/{slug}%23reviews`. Logged in → opens `ReportReviewDialog`
- `ReportReviewDialog` (shadcn `Dialog`): title "Report this review", `RadioGroup` of the four reasons with visible
  labels, `Textarea` "Details" (required only for Other, helper text says so, counter "0 / 200"), Cancel and a
  destructive-outline "Send report". Pending: spinner, disabled. Success: dialog closes, toast "Thanks. Our team
  will look at it." and the button becomes disabled text "Reported" (lucide `Check`) for the rest of the visit.
  `ALREADY_REPORTED` shows the same "Reported" state with the toast "You already reported this review." Own review
  → toast "You can't report your own review." 404 → toast "This review is no longer available." Focus returns to
  the trigger on close
- The public page cannot know who is logged in when it is cached, so the button appears on every review and the
  server decides (§6 Q11)

**Edge cases:** an admin hides the review between page load and report (404); a user reports, logs out and another
user on the same device reports (two rows, count 2); a barber reports a review of another shop from the public page
(allowed, like any logged-in user).

**Tests:**
- `report-review.db.test.ts`: `customer reports a review: 201, row inserted, report_count 1`, `barber and admin can
  report` (FR-REV-04 "anyone logged in"), `409 ALREADY_REPORTED on a second report and count stays 1`, `two users
  give report_count 2`, `403 for reporting own review`, `404 for a hidden review`, `404 for a review of a suspended
  shop`, `barber reports own shop review while shop is pending`, `400 for an unknown reason`, `400 for other
  without details`, `stores label and details in reason`, `401 without a cookie`, `reported review is returned by
  the moderation query` (the repository query 9.4 will reuse: `report_count > 0 AND NOT is_hidden`, newest reports
  first by count)
- Web: `report-review-dialog.test.tsx` (`other requires details`, `sends reason and details`, `already reported
  shows reported state`), `report-review-button.test.tsx` (`guest gets a login link with next`)

**Acceptance criteria:**
- [ ] `report_count` rises by exactly one per user per review (tested)
- [ ] BUILDPLAN *Done when* "appears in admin moderation queue": the moderation query returns the reported review
      (tested here); the queue page is checked in 9.4
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

## 5. Implementation order

1. **7.1** first: shared contracts, error codes, `recalcShopRating`, review events and the booking review state.
   Every other task uses them
2. **7.2**: customer list, edit and UI. It needs `MyReview` and the booking review state from 7.1, and the seed
   additions make 7.3 and 7.4 easy to check live
3. **7.3**: barber list and reply. It reuses the review select from 7.2
4. **7.4**: report route and dialog. Last, because its button goes on both the public card and the barber card
   built in 7.3

BUILDPLAN order is kept. One commit per task: `feat(reviews): 7.x <title>`. After 7.4, add a *Review rules*
paragraph to ARCHITECTURE §8 (edit window, one reply, report rules, `recalcShopRating`) and log it in MEMORY.md
*Decisions log*.

## 6. Risks and open questions

| # | Question or risk | Proposed answer | Needs human? |
|---|---|---|---|
| 1 | Is the comment required? FR-REV-01 says "1–5 stars and a comment" | Optional, up to 1000 characters. Many customers leave stars only, and a forced comment produces filler text | Answered 2026-11-23: optional |
| 2 | Status code for reviewing a booking that is not completed | 403 `REVIEW_NOT_ALLOWED`, as BUILDPLAN *Done when* says | No |
| 3 | Time limit to write a review after the visit | None in v1. Only completed bookings qualify, which already ties the review to a real visit | Answered 2026-11-23: no limit |
| 4 | Can a customer review a shop that is now suspended or rejected? | Yes. The review counts toward the rating but is public only while the shop is public | No |
| 5 | Does editing a review remove or flag the barber's reply? | No. The reply stays. The 7-day window keeps late rewrites rare | Answered 2026-11-23: reply stays |
| 6 | Can the barber edit or delete the reply? | Edit any time (`PATCH`), no delete. "One per review" holds because the reply is a single column guarded on insert | Answered 2026-11-23: edit yes, delete no |
| 7 | Do barbers see the report count of their reviews? | No. Moderation data stays with admins; barbers only see "Hidden by a moderator" after a hide | No |
| 8 | New rating appears on cached public pages with a delay | Accept the `cacheLife('minutes')` delay (about 1 minute, decision 2026-11-18). The barber dashboard and My reviews are live | No |
| 9 | 7.4 *Done when* needs the admin queue, which is 9.4 | Phase 7 tests the moderation query; 9.4 checks the page. Tracker shows 7.4 ✅ with this note | Answered 2026-11-23: accepted |
| 10 | Auto-hide after N reports? | No. Admins decide (FR-REV-04 "Admins can hide it"), so a group cannot silence a fair review | No |
| 11 | The cached public page cannot hide the Report button on the visitor's own review | Show it on every review; the API answers 403 and the UI shows a clear toast | No |
| 12 | Phase 6 review may change `BookingSummary`, `booking-card.tsx`, the barber sidebar or the dashboard | Re-read those before approval and update §4 if they changed | Checked 2026-11-23 after the Phase 6 review: fixes `4799db9` only touched tests and the optimistic rollback in `lib/queries/barber-bookings.ts`. No reused contract changed |
| 13 | Barber sees the customer's full name on reviews | Yes, consistent with Phase 6 (barber sees name, phone and email on own bookings). Public pages keep "Ali H." | No |
| 14 | SRS path `POST /reviews/:id/reply` vs `/barber/reviews/:id/reply` | Use the barber path to keep one role gate per area. Recorded here and in ARCHITECTURE §8 after the build | No |

## 7. Phase verification checklist

- [ ] Every in-scope task meets its acceptance criteria
- [ ] BUILDPLAN *Definition of done* holds for every task (Zod, role and ownership checks, 403 tests, loading,
      empty and error states, 360 px)
- [ ] Live check in Chrome after `npm run db:seed`: `customer@demo.com` reviews the unreviewed completed booking,
      sees it in My reviews and edits it; `barber@demo.com` sees it in `/barber/reviews`, replies, and the reply and
      new rating show on the public shop page; a third user reports a review and gets "Reported"; dark mode and 360 px
- [ ] MEMORY.md tracker, pipeline and session log updated; ARCHITECTURE §8 review rules added
- [ ] No secrets committed. No new env vars

## 8. Implementation notes

<!-- Filled by /build-phase: deviations from this spec, with reasons. -->

- **7.1, malformed ids answer 400, not 404.** `reviewIdParamsSchema` uses `uuidSchema`, so a malformed id is a
  400 `VALIDATION_ERROR` on every review route. This matches the other logged-in routes (Phases 5 and 6, and the
  Phase 6 review fix that tests 400 for malformed ids). The 404 rule stays for public Phase 4 pages only
- **7.1, the edit window includes its last instant.** `canEditReview` allows `now <= createdAt + 7 days`, so the
  rules test "editable until exactly 7 days" holds; rule 2 of 7.2 (`now >= editableUntil` → closed) is one
  millisecond stricter. The tests follow the rules module
- **7.1, the 7.2 API landed in the 7.1 commit.** `GET /reviews/me` and `PATCH /reviews/:id` share the service,
  repository and router with the create route, so they and their tests (`my-reviews.db.test.ts`) are in the 7.1
  commit. The 7.2 commit holds the seed and the customer UI
- **7.1, review events carry `{ id, shopId, rating }`**, not the full review, so no comment text can reach a log
  or a notification payload by accident
- **7.1, test cleanup.** `deleteTestUsers` now deletes reviews first, because reviews restrict deletes of
  bookings, shops and users
- **7.2, "Edit review" on a booking links to My reviews.** `BookingReviewState` has no comment, so the dialog
  cannot be prefilled from the booking card. The card's "Edit review" goes to `/account/reviews?edit=<id>`, which
  opens the edit dialog for that review. Creating a review still happens in place on the card
- **7.2, rating words** (`RATING_WORDS`) live in `packages/shared/src/reviews/constants.ts` next to the other review
  constants
- **7.3, report menu on hidden reviews.** The barber's "More actions" menu is not shown on a hidden review, because
  the report route answers 404 for hidden reviews
- **7.3, reply tests also cover the client length check** (a 1-character reply is refused before sending) and the
  page's empty and error states
- **7.4, extra tests:** a malformed id answers 400; a forbidden own-review report leaves `report_count` at 0
- **Commits.** Each task is one commit as planned. Where a file holds work of two tasks (fixtures, the review query
  hooks, the barber card, the role table), the earlier task's commit contains only its own part
- **Not done in this build: the live Chrome check in §7.** It needs `npm run db:seed` (resets every table of the
  shared dev database) and running both dev servers, and the C: drive of this machine ran out of space during the
  build. It is left for the human or the review step; the component tests cover the UI states and keyboard use
- **Tooling.** `graphify-out/` (output of the human's graphify tool, untracked) was added to `.prettierignore`, so
  `npm run lint` checks only project files
