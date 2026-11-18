# Phase 03 — Barber onboarding and shop management — Review

| Field | Value |
|---|---|
| Phase | 03 — Barber onboarding and shop management |
| Date | 2026-11-18 |
| Base commit | `70d8556` |
| Head commit | `ac6f81f` |
| Reviewer | `phase-reviewer` agent (fresh context, read-only) |

---

## Verdict: PASS WITH NOTES

## Checks
| Check | Result |
|---|---|
| npm run lint | pass (eslint clean, "All matched files use Prettier code style!") |
| npm run typecheck | pass (all workspaces, exit 0) |
| npm test | pass (465 passed, 0 failed: api 292 in 33 files, web 133 in 25 files, shared 40 in 4 files) |

## Task conformance
| Task | Status | Notes |
|---|---|---|
| 3.1 | met | Signature is built only from the caller's own shop folder. Signed params are `folder`, `timestamp` and `allowed_formats`. 30/min per user, 503 when the store is not configured. `verifyImage` checks folder, format and size, and the URL saved comes from the server. All spec tests are present. The live Cloudinary upload is still open (no keys yet, recorded in §8) |
| 3.2 | met | Create runs in one transaction (owner staff row and 7 hours rows), with the slug retry and `23505` mapped to SHOP_EXISTS. Submit locks the row and checks status, then the missing list (order change recorded in §8). Migration 0004 back-fills existing rows and the seed sets `submitted_at`. There are isolation and parallel-create tests |
| 3.3 | met | 1 req/s shared queue, 24 h / 500-entry cache, 5 s timeout, injected geocoder, coordinate inputs as the alternative to dragging. Live check still open |
| 3.4 | met | Upsert of all 7 rows, overlap check after `lockShop`, `assertOwned` on staffId, overlapping-bookings count, past and >365-day guards |
| 3.5 | met | CRUD, reorder (exact set, 403 for foreign ids), active-category check, SERVICE_IN_USE |
| 3.6 | met | LAST_STAFF checked under lock, OWNER_STAFF, STAFF_IN_USE, staff-folder photo check, old asset destroyed after commit |
| 3.7 | met | 10-photo limit under lock, with a concurrency test. Destroy runs after the DB write and a failed destroy is only logged. CONFLICT on a duplicate publicId |
| 3.8 | met | Six steps, step kept in the URL, resume logic, focusable missing-items summary, sticky action bar on phones. Live 360/1440 px run still open |
| 3.9 | partly met | Layout, banner, pages and change-password are all there. Gaps: forms not on React Hook Form (not recorded in §8), touch targets under 44 px, and one off-token colour (findings below) |

## Findings

### [Medium] 401/403 tests cover one route per module, not every route
- **Where:** apps/api/src/modules/services/services.db.test.ts:211-219, photos/photos.db.test.ts:201-209, staff/staff.db.test.ts:189-197, availability/availability.db.test.ts:76-84, shops/shops.db.test.ts:101-115
- **Problem:** CLAUDE.md §4 and the review checklist require 401 and 403 (customer, admin) tests for every route. Each module tests only one route. These routes have no role-denial test at all: `GET/DELETE /barber/time-off`, `GET /barber/shop/hours`, `PATCH/DELETE /barber/staff/:id`, `GET /barber/staff`, `PUT /barber/services/order`, `PATCH/DELETE /barber/services/:id`, `PUT/DELETE /barber/shop/logo|cover`, `DELETE /barber/shop/photos/:id`, `PUT /barber/shop/photos/order`, `PATCH /barber/shop` and `POST /barber/shop/submit`. The guard is a single router-level middleware (`app.ts:86-87`), so the real risk is low today. But nothing would catch a route later mounted outside that router.
- **Evidence:** `it('403 for customer', ...) expect((await create(customer)).status).toBe(403);` is the only role test in services.
- **Fix:** Add one table-driven test that loops over every `[method, path]` under `/api/v1/barber/*`, `/uploads/signature` and `/geocode`, and asserts 401 for a guest and 403 `FORBIDDEN` for a customer and an admin.

### [Medium] Unrecorded deviation: four forms do not use React Hook Form, and time-off errors are not tied to fields
- **Where:** apps/web/src/components/barber/staff-dialog.tsx:40-77, hours-editor.tsx, booking-rules-form.tsx:38-67, time-off-dialog.tsx:47-96
- **Problem:** Spec 3.9 says "Every form uses React Hook Form with the shared Zod schemas … errors under fields with `aria-describedby`". These four forms keep their own `useState` validation, and §8 *Implementation notes* does not mention it. `TimeOffDialog` shows every error, including field-level ones like "The end must be after the start.", only in a top `FormAlert`. Its date and time inputs carry no `aria-invalid` and no `aria-describedby`.
- **Evidence:** `const [startDate, setStartDate] = useState(today); … setError('The end must be after the start.')`, with no RHF import in these files.
- **Fix:** Either move them to RHF with the shared schemas, or record the deviation in §8. In either case, put the time-off range errors under the end field with `aria-invalid` and `aria-describedby`.

### [Medium] Touch targets under 44 px
- **Where:** Retry buttons with `size="sm"` (`h-8`, 32 px) in apps/web/src/components/barber/barber-shell.tsx:73-79, services-manager.tsx:155, staff-manager.tsx:~62, time-off-list.tsx:~40, onboarding/onboarding-wizard.tsx:291-297. Standalone switches (about 18×32 px, no clickable label around them) in services-manager.tsx:133-138 ("Visible") and staff-manager.tsx:106-111 ("Active")
- **Problem:** CLAUDE.md §5 and spec 3.9 require touch targets of at least 44 px. These are main controls on the 360 px layouts.
- **Fix:** Use the default button size (`h-11`) for Retry. For the switches, wrap each one in a `min-h-11` label or row as `hours-editor.tsx:117` and `time-off-dialog.tsx:127` already do, or enlarge the hit area with padding or a pseudo-element.

### [Medium] Off-token colour on the Resubmit button is unreadable in dark mode
- **Where:** apps/web/src/components/barber/shop-status-banner.tsx:70
- **Problem:** `bg-white text-foreground` uses a raw palette colour (`white`) instead of a token. In `.dark`, `--foreground` is `#FAFAF9`, which puts near-white text on a white button. `next-themes` with `attribute="class"` is already wired in `components/providers.tsx:21`, so this breaks as soon as dark mode is enabled.
- **Evidence:** `className="w-fit bg-white text-foreground hover:bg-white/90"`
- **Fix:** Use tokens that pair correctly in both modes, for example `bg-card text-card-foreground hover:bg-card/90`, or the `outline` variant.

### [Low] Cancel during the signature request does not stop the upload
- **Where:** apps/web/src/lib/cloudinary.ts:59; apps/web/src/components/shop/image-uploader.tsx:81-90
- **Problem:** The Cancel button appears as soon as `phase === 'uploading'`, which is before `POST /uploads/signature` returns. If the user clicks it then, the `AbortController` is already aborted when `uploadToCloudinary` calls `signal.addEventListener('abort', …)`. That listener never fires on an already-aborted signal, so the file uploads and `onUploaded` saves it anyway.
- **Fix:** In `uploadToCloudinary`, reject with `UploadAbortedError` right away if `signal?.aborted`. Or check `controller.signal.aborted` after the signature `await` in `start()`.

### [Low] Deleting or replacing one staff photo can destroy another staff member's photo
- **Where:** apps/api/src/modules/staff/service.ts:63-80, 101
- **Problem:** `update` and `create` accept a `photoPublicId` that another staff row in the same shop already uses. Replacing or deleting either row then destroys the asset the other row still shows. Separately, `setBrand` (photos/service.ts:22-25) reads the previous id and writes the new one outside a transaction, so two parallel logo saves can orphan an asset.
- **Fix:** Reject a `photoPublicId` already used by another staff row (409 `CONFLICT`, as gallery does). Optionally do the read and write of `setBrand` in one transaction with `lockShop`.

### [Low] Duplicate `serviceIds` give a generic 409 CONFLICT instead of 400
- **Where:** packages/shared/src/schemas/catalog.ts (createStaffSchema/updateStaffSchema `serviceIds`); apps/api/src/modules/staff/repository.ts `replaceServices`
- **Problem:** `serviceIds: [a, a]` passes Zod and then hits the `staff_services` primary key (23505), which maps to 409 `CONFLICT`. `reorderSchema` already refines against duplicates; these arrays do not.
- **Fix:** Add the same no-duplicates refine to `serviceIds` (and to `staffIds` in createServiceSchema for consistency).

### [Low] Geocode timeout does not limit time spent waiting in the queue
- **Where:** apps/api/src/lib/geocode.ts:98-104
- **Problem:** `AbortSignal.timeout(5000)` starts only when a request leaves the 1 req/s queue. With N callers queued, the last one waits about N seconds before its 5 s timer even starts. The spec edge case says "the 5 s timeout bounds the wait". The per-user rate limit does not cap the global queue.
- **Fix:** Record the enqueue time, and throw `GeocodeUnavailableError` without calling upstream if waiting would go past the deadline.

### Note (not a code defect): live checks are open
The *Done when* items that need real services are unverified, and §8 records this honestly: 3.1 and 3.7 need a real Cloudinary upload and delete, 3.3 needs Nominatim search and pin drag, 3.8 and 3.9 need the wizard and editor pages at 360, 768, 1024 and 1440 px. M1 should not be ticked until a human has run them.

## Good practices worth keeping
- Ownership is resolved only from `req.user.id` (`getOwnShop`), and every client-supplied id goes through `assertOwned` (404 vs 403 `NOT_OWNER`), with cross-shop tests in every module.
- Count and overlap rules (photo limit, last staff, time-off overlap, submit) run under `lockShop`, and the photo limit is proven with a parallel test.
- The image store and geocoder are injected, the server verifies each Cloudinary asset and stores its `secure_url` (the URL is never taken from the client), and destroy runs after the DB write and only logs on failure.

---

## Disputed findings

None. No Critical or High findings, so no fixes were required before closing. The Medium and Low findings are
carried to MEMORY.md *Known issues*.

## Re-review

Not needed: nothing was fixed after the review.

## Live run (main session with the human, 2026-11-18, local dev, real Cloudinary and Neon)

This section was added by the main session after the review. It records what the live run showed and does not change
the reviewer's text above.

| Check | Result |
|---|---|
| Register a new barber → lands on `/barber/onboarding` | pass |
| Wizard steps 1–6 at 1440 px, submit → shop `pending` with `submitted_at` set | pass (verified in the DB: owner staff row, 7 hours rows, 1 service, pin saved) |
| 3.1 / 3.7 real Cloudinary upload (logo, cover, gallery, staff photo) | pass (assets present under `barber-booking/shops/<shopId>/<purpose>`) |
| 3.6 / 3.7 deleting a barber removes the photo from Cloudinary | pass (staff asset gone, no failed-delete log) |
| Editor pages save: hours, time off (all-day range stored as shop-local midnights), new barber | pass |
| Pending banner, sidebar active state, status badge | pass |
| 360 px: `/barber/services`, `/barber/hours`, `/barber/shop` in a 360 px iframe | pass (no horizontal page scroll; mobile top bar shown) |
| 3.3 live Nominatim search | **fail, environment**: Nominatim answers 403 to every Node.js request from this machine while `curl` with the same User-Agent and IP gets 200. The manual pin fallback and coordinate inputs worked |
| 768 / 1024 px, sheet menu opened by touch | not checked (the browser window could not be resized) |

New UI issues seen live, added to MEMORY.md *Known issues*:
- The services table scrolls sideways inside the narrow wizard card (step 4); switch to cards below the `lg` width there
- Native time inputs (`w-32`) cut off "10:00 AM" in a 12-hour locale; widen them
- Next.js 16 dev warning on `/barber`: "Could not validate that a segment in your UI has instant navigation" (dev only)
