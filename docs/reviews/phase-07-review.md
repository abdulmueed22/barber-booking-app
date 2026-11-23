# Phase 07 — Reviews — Review report

| Field | Value |
|---|---|
| Phase | 07 — Reviews |
| Date | 2026-11-23 |
| Reviewer | `phase-reviewer` agent (separate context, read-only) |
| Base commit | `94e6f96` |
| Head commit | `5648fa6` (code head; `3d70346` on top only adds the Phase 8 spec, docs only) |
| Verdict | **PASS WITH NOTES** |

---

## Verdict: PASS WITH NOTES

I found no Critical, High or Medium issues. All checks pass. There are three Low findings and one open item: the live Chrome check in spec §7 has not been run.

## Checks
| Check | Result |
|---|---|
| npm run lint | pass (eslint clean, Prettier "All matched files use Prettier code style!") |
| npm run typecheck | pass (api, web, shared, exit 0) |
| npm test | pass on the Phase 7 scope. I did not run the full 30-minute API suite. API `npx vitest run src/modules/reviews src/db/seed src/modules/bookings/service` against the real DB: 10 files, 122 passed, 1 skipped. Web full suite: 69 files, 367 passed. Shared: 10 files, 87 passed |

The one skipped API test is intended. It is `it.skipIf(route.denied.length === 0)` for `POST /reviews/:id/report`, which denies no role. That route's 403 case (reporting your own review) is covered in `report-review.db.test.ts:84`.

## Task conformance
| Task | Status | Notes |
|---|---|---|
| 7.1 | met | Ownership is checked in the service, including walk-ins. Non-completed bookings get 403 `REVIEW_NOT_ALLOWED` with `details.status`. A second review gets 409 `REVIEW_EXISTS`, both from the pre-check and from the `one_review_per_booking` 23505. Writes take `lockShop`, insert and call `recalcShopRating` in one transaction, and the rollback is tested (`create-review.db.test.ts:91`). Bookings get `review` and `canReview` through a left join. Events fire after commit with `{id, shopId, rating}` only. The role table covers all 8 routes. The deviations (400 for malformed ids, an inclusive edit window, the 7.2 API landing in the 7.1 commit) are recorded |
| 7.2 | met | `GET /reviews/me` and `PATCH /reviews/:id` check ownership, then hidden, then the edit window, under the shop lock. Recalculation runs only when the rating changes. The seed has one editable and one locked review. The UI has the dialog, star radiogroup, My reviews page, and loading, empty and error states. "Edit review" on a booking links to `/account/reviews?edit=`, which is a recorded deviation. The public shop average is covered by an API test (`create-review.db.test.ts:208`). The live Chrome check is still open (see below) |
| 7.3 | met | Every handler starts with `getOwnShop`. Another shop's review gets `NOT_OWNER`. The guarded reply `UPDATE … barber_reply IS NULL AND NOT is_hidden` is tested with parallel requests. The summary comes from one aggregate over non-hidden reviews, with average and count from `shops`. The page has filters in the URL, a filter-empty state and the sidebar item. The dashboard tile links to the page |
| 7.4 | met | Hidden and non-public reviews get 404, except for the shop's own barber. Your own review gets 403. The report insert and `report_count + 1` run in one transaction. A repeat report gets 409 `ALREADY_REPORTED` and the count is unchanged. The moderation query is tested. The admin queue page is deferred to 9.4 as agreed |

## Findings
### [Low] The report route has no explicit `authorize(...)`
- **Where:** `apps/api/src/modules/reviews/routes.ts:80-87`
- **Problem:** CLAUDE.md §4 asks for a role check on every route. The route runs only `authenticate`. The spec allows any logged-in role, so nothing is exposed today. But if a new role is added later, it will be let through silently.
- **Evidence:** `reviews.post('/:id/report', authenticate, noStore, reportLimiter, validate(...), report.report)`
- **Fix:** Add `authorize('customer', 'barber', 'admin')` so the allowed roles are stated in the code.

### [Low] The reply form stays open next to the optimistic reply while the request is pending
- **Where:** `apps/web/src/components/barber/reviews/barber-review-card.tsx:119` and `:146`
- **Problem:** `onMutate` writes the reply into the cache straight away. But `mode` stays `'create'` until `onSuccess`, so the card shows the "Your reply" box and the open `ReplyForm` at the same time. This is a visual glitch, most noticeable on slow connections.
- **Evidence:** `{review.barberReply && mode !== 'edit' && (…Your reply…)}`, followed by `{mode ? <ReplyForm …/> : …}`
- **Fix:** Close the form right after `mutate` is called (the error path already resets it), or hide the reply box while `mode === 'create'`.

### [Low] Closing the edit dialog opened through `?edit=` can briefly reopen it
- **Where:** `apps/web/src/components/review/my-reviews-list.tsx:44-58`
- **Problem:** `close()` calls `setEditing(null)` and then `router.replace(...)`. On the next render `editParam` is still in `useSearchParams` until the navigation finishes, so `fromLink` finds the review again and the dialog mounts once more for a moment. That is a flicker, and focus may jump.
- **Evidence:** `const fromLink = editParam && editing === null ? reviews.data?.data.find(...) : undefined;`
- **Fix:** Track a local `dismissedEditParam` state (or a ref) and skip `fromLink` when it equals `editParam`.

### Open item: live Chrome check in spec §7 not done
- The builder recorded this in Implementation notes because the C: drive was full. The automated tests cover the BUILDPLAN *Done when* items through the API and component tests. The live checks still need a human after `npm run db:seed`: the review → reply → public page flow, "Reported", dark mode and 360 px. I did not run the seed, because it resets the shared dev database.

## Good practices worth keeping
- Concurrency rules are enforced in the database and proven with parallel tests: `lockShop` plus `recalcShopRating` in one transaction, the guarded single-statement reply update, and constraint-specific 23505 mapping to `REVIEW_EXISTS` and `ALREADY_REPORTED`.
- Responses never include internal fields. Review rows map to `MyReview` and `BarberReview` without `customer_id` or `report_count`, event payloads carry no comment text, and tests assert that `customer_id` is absent.
- `review-roles.db.test.ts` checks every Phase 7 route from one table: 401, 403 per denied role, 403 `NOT_OWNER`, 400 for a malformed id and 404 for an unknown id.

Files reviewed (main): `apps/api/src/modules/reviews/` (service.ts, barber-service.ts, report-service.ts, repository.ts, barber-repository.ts, report-repository.ts, rating.ts, routes.ts, barber-routes.ts, tests), `apps/api/src/modules/bookings/repository.ts`, `apps/web/src/components/review/`, `apps/web/src/components/barber/reviews/`, `packages/shared/src/schemas/review.ts`.

---

## Fixes

No Critical or High findings. At the human's request the three Low findings were fixed afterwards, in
`fix(reviews): phase 7 review notes`:

| # | Finding | Resolution |
|---|---|---|
| 1 | [Low] Report route without explicit `authorize` | `authorize('customer', 'barber', 'admin')` added; existing tests show all three roles can report and a guest gets 401 |
| 2 | [Low] Reply form open beside the optimistic reply | The form closes as soon as the reply is sent; the error path still rolls the card back with a toast. New test: `the form closes as soon as the reply is sent` |
| 3 | [Low] `?edit=` dialog reopens on close | The closed `edit` id is remembered and skipped until the URL updates. New `my-reviews-list.test.tsx`; its reopen test fails on the old code and passes now |

## Disputed findings

None.

## Re-review

Not needed (nothing was fixed).
