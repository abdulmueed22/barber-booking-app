# Phase 03 — Barber onboarding and shop management — Specification

| Field | Value |
|---|---|
| Phase | 03 — Barber onboarding and shop management (BUILDPLAN Phase 3, P1) |
| Status | Implemented  <!-- Draft → Approved → Implemented → Reviewed --> |
| Milestone | **M1**: register, log in, a barber creates a shop |
| Author | Claude (phase-spec skill) |
| Created | 2026-11-18 |
| Approved | 2026-11-18 (human: "spec approved", all §6 answers as proposed) |
| Base commit | `70d8556` |

## 1. Goal

A newly registered barber goes through `/barber/onboarding`: shop details, address with a map pin, weekly hours,
services and photos. The barber then submits the shop for admin approval, and it waits as `pending`. After that the
barber manages everything from a sidebar dashboard (`/barber/shop`, `/services`, `/staff`, `/hours`, `/settings`) and
always sees whether the shop is pending, rejected (with the reason) or suspended. Images go straight from the browser
to Cloudinary with a server-signed upload. Every API route checks role and ownership.

## 2. Scope

| Task | Title | Pri | Needs | In scope? |
|---|---|---|---|---|
| 3.1 | `POST /uploads/signature` (Cloudinary signed upload) + reusable `<ImageUploader>` (type/size checks) | P1 | 2.2 | ✅ |
| 3.2 | Shop API: create (status `pending`, default staff), get own, update, submit; slug; ownership | P1 | 2.2 | ✅ |
| 3.3 | Address → lat/lng via Nominatim (throttled, cached) + draggable pin | P2 | 3.2 | ✅ |
| 3.4 | `PUT /barber/shop/hours` (7 rows) + time off (shop or staff) | P1 | 3.2 | ✅ |
| 3.5 | Services CRUD (name, category, duration, price, active) + reorder | P1 | 3.2 | ✅ |
| 3.6 | Staff CRUD + assign services to staff | P2 | 3.5 | ✅ |
| 3.7 | Photos: logo, cover, gallery (max 10); delete also removes from Cloudinary | P1 | 3.1, 3.2 | ✅ |
| 3.8 | `/barber/onboarding` wizard: details → address + map → hours → services → photos → submit | P1 | 3.2–3.7 | ✅ |
| 3.9 | Barber sidebar layout + `/barber/shop`, `/services`, `/staff`, `/hours`, `/settings`; pending/rejected banner | P1 | 3.8 | ✅ (adds a change-password API for `/barber/settings`, §6 question 6) |

2.2 and 2.3 show 🟡 in the MEMORY tracker only because their browser checks at four widths are still open. Their code
passed the Phase 2 review, so nothing here waits on them. No task is deferred.

**Out of scope for this phase:**
- Admin approval, rejection and suspension (9.2). This phase only produces `pending` shops with `submitted_at` set
- Public shop pages and search (Phase 4). Shop data is only visible to its owner in this phase
- Slots and bookings (Phases 5–6). Time off does not cancel bookings; the API only reports how many it overlaps
- `/barber` dashboard content (6.5), `/barber/calendar` and `/barber/bookings` (6.2, 6.3), `/barber/reviews` (7.3).
  `/barber` keeps a short placeholder inside the new layout, and the sidebar only lists pages that exist
- Notification settings on `/barber/settings` (Phase 8, with 8.3). Editing name and phone (built with `/account/profile`)
- Per-staff weekly working days (SRS "set their days"). In v1 staff follow shop hours, and absences are staff time
  off (§6 question 10)
- Changing a shop's time zone. Every shop keeps `Asia/Karachi`
- Cleaning up uploads that were never saved (orphan Cloudinary assets). Phase 11 can add a sweep
- Chatbot reindexing on shop change. Task 10.3 reads `updated_at > indexed_at`, which this phase keeps current

## 3. Prerequisites

- MEMORY.md: Phase 2 Review ✅ (re-review PASS WITH NOTES, commit `2532d5b`), 1.2 ✅ (tables exist), 1.5 ✅ (shared schemas)
- `NOMINATIM_USER_AGENT` is set in the local `.env` (2026-11-18)
- **Human, before task 3.1 is checked live:** create a free Cloudinary account (no card needed). Put
  `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET` in the root `.env`. Tests do not need
  them, because they use a fake image store
- **Human:** set `NOMINATIM_USER_AGENT` in the root `.env` to an app name with a contact address, as the Nominatim
  usage policy asks. The value stays local and is never committed
- New web dependencies (all free, MIT/BSD): `leaflet`, `react-leaflet` (v5, React 19), `@types/leaflet`, `date-fns`,
  `date-fns-tz`. New api dependency: `cloudinary` (official SDK, MIT)
- New shadcn components: `sidebar`, `sheet`, `dialog`, `alert-dialog`, `switch`, `select`, `checkbox`, `textarea`,
  `badge`, `table`, `progress`, `tooltip`
- Environment variables (add to `.env.example`, `config/env.ts` and ARCHITECTURE §13):
  - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` are already in `.env.example` and are now
    validated: all three or none, and required when `NODE_ENV=production`. When they are missing, upload routes answer
    503 `UPLOADS_UNAVAILABLE`
  - `NOMINATIM_USER_AGENT` is already in `.env.example` and is now validated: default `barber-booking-dev`, required
    in production
  - `GEOCODE_COUNTRY_CODES` (new): the Nominatim `countrycodes` filter, default `pk`

## 4. Task specifications

### Shared contracts (built in 3.2, extended by each task)

**Error codes** added to `ERROR_CODES` in `packages/shared/src/api.ts`:

| Code | Status | When |
|---|---|---|
| `NOT_OWNER` | 403 | The resource or a referenced id belongs to another shop |
| `NO_SHOP` | 404 | The barber has no shop yet (`GET /barber/shop` and every `/barber/*` route) |
| `SHOP_EXISTS` | 409 | A barber who already has a shop calls `POST /barber/shop` |
| `SHOP_INCOMPLETE` | 409 | Submit while required data is missing. `details.missing: string[]` |
| `INVALID_SHOP_STATUS` | 409 | Submit when the shop is already submitted and pending, approved, or suspended |
| `PHOTO_LIMIT` | 409 | An 11th gallery photo |
| `INVALID_IMAGE` | 400 | The Cloudinary asset is missing, outside the shop folder, not JPG/PNG/WebP, or over 5 MB |
| `TIME_OFF_OVERLAP` | 409 | New time off overlaps existing time off in the same scope |
| `SERVICE_IN_USE` | 409 | Deleting a service that bookings reference |
| `STAFF_IN_USE` | 409 | Deleting a staff member that bookings reference |
| `LAST_STAFF` | 409 | Deactivating or deleting the shop's last active staff member |
| `OWNER_STAFF` | 409 | Deleting the owner's own staff row (`staff.user_id` set) |
| `WRONG_PASSWORD` | 400 | Change password with a wrong current password. 400, not 401, so `apiFetch` does not try a refresh |
| `UPLOADS_UNAVAILABLE` | 503 | Cloudinary keys are not configured |
| `GEOCODE_UNAVAILABLE` | 503 | Nominatim timed out or failed |

**Roles for every `/api/v1/barber/*`, `/api/v1/uploads/*` and `/api/v1/geocode` route:** `authenticate` +
`authorize('barber')`. Guest → 401 `UNAUTHORIZED`. Customer → 403 `FORBIDDEN`. Admin → 403 `FORBIDDEN`, because admins
act from `/admin` in Phase 9 (MEMORY decision 2026-11-17). Every such route sends `Cache-Control: no-store`.
In the tables below, "403" without a code means `FORBIDDEN` for customer and admin.

**Ownership** (`apps/api/src/modules/shops/ownership.ts`, used by every module of this phase):
- `getOwnShop(db, userId)` returns the shop row where `owner_id = userId`, or throws 404 `NO_SHOP`. Routes never take
  a shop id from the client. The shop is always resolved from `req.user.id`
- `assertOwned(rows, ids, shopId)` for ids in the path or body (service, staff, photo, time off): an id with no row →
  404 `NOT_FOUND`; a row whose `shop_id ≠ shopId` → 403 `NOT_OWNER`. This is the ownership check in the service that
  CLAUDE.md §4 requires
- `lockShop(tx, shopId)`: `SELECT … FOR UPDATE` on the shop row. Used wherever a count or overlap check must not race
  (photo limit, time-off overlap, last-staff rule, submit)

**Shared Zod schemas** (new files in `packages/shared/src/schemas/`, exported from `index.ts`; every object is `.strict()`):

```ts
// shop.ts
shopNameSchema        = z.string().trim().min(2).max(120)
shopDescriptionSchema = z.string().trim().max(2000)
createShopSchema = { name: shopNameSchema, description: shopDescriptionSchema.optional(), phone: phoneSchema }
updateShopSchema = createShopSchema.partial().extend({
  description: shopDescriptionSchema.nullable().optional(),
  address: z.string().trim().min(5).max(300).optional(),
  city:    z.string().trim().min(2).max(80).optional(),
  area:    z.string().trim().max(80).nullable().optional(),
  lat: latitudeSchema.optional(), lng: longitudeSchema.optional(),     // refine: both or neither
  autoConfirm: z.boolean().optional(),
  minNoticeMin: z.number().int().min(0).max(10_080).optional(),        // up to 7 days
  maxDaysAhead: z.number().int().min(1).max(365).optional(),
}) // refine: at least one key

// availability.ts
shopHoursDaySchema = { weekday: weekdaySchema, isClosed: z.boolean(),
                       opensAt: timeOfDaySchema.nullable(), closesAt: timeOfDaySchema.nullable() }
  // refine: closed → both null; open → both set and closesAt > opensAt ("Closing time must be after opening time")
putShopHoursSchema  = { hours: z.array(shopHoursDaySchema).length(7) }   // refine: weekdays 0–6 each exactly once
createTimeOffSchema = { staffId: uuidSchema.nullable().default(null), startsAt: isoDateTimeSchema,
                        endsAt: isoDateTimeSchema, reason: z.string().trim().max(200).optional() }
  // refine: endsAt > startsAt; endsAt - startsAt ≤ 90 days
timeOffQuerySchema  = { from: isoDateSchema.optional(), to: isoDateSchema.optional() }

// catalog.ts
serviceBaseSchema = { name: z.string().trim().min(2).max(100), description: z.string().trim().max(500).optional(),
                      categoryId: uuidSchema.nullable().optional(), durationMin: durationMinSchema,
                      price: moneySchema, isActive: z.boolean().default(true) }
createServiceSchema = serviceBaseSchema.extend({ staffIds: z.array(uuidSchema).max(50).optional() })
updateServiceSchema = serviceBaseSchema.partial()                     // refine: at least one key
reorderSchema       = { ids: z.array(uuidSchema).min(1).max(200) }   // refine: no duplicates
createStaffSchema   = { name: personNameSchema, serviceIds: z.array(uuidSchema).max(200).default([]),
                        photoPublicId: z.string().max(255).nullable().optional() }
updateStaffSchema   = createStaffSchema.partial().extend({ isActive: z.boolean().optional() })

// uploads.ts
UPLOAD_PURPOSES       = ['logo', 'cover', 'gallery', 'staff'] as const
uploadSignatureSchema = { purpose: z.enum(UPLOAD_PURPOSES) }
savedImageSchema      = { publicId: z.string().min(1).max(255) }
IMAGE_MAX_BYTES = 5 * 1024 * 1024; IMAGE_FORMATS = ['jpg', 'png', 'webp']; GALLERY_MAX = 10
```

**Shared response types** (`packages/shared/src/types/barber.ts`): `MyShop`, `ShopHoursDay`, `ShopPhoto`,
`ServiceItem`, `StaffMember`, `TimeOffItem`, `Category`, `UploadSignature`, `GeocodeResult`. Cloudinary public ids are
never returned, only URLs.

```ts
type MyShop = { id; slug; name; description: string | null; phone: string | null; address; city; area; lat; lng;
  logoUrl; coverUrl; status: ShopStatus; rejectReason: string | null; submittedAt: string | null;
  approvedAt: string | null; autoConfirm; minNoticeMin; maxDaysAhead; timezone; avgRating; reviewCount;
  hours: ShopHoursDay[]; photos: ShopPhoto[]; counts: { activeServices: number; activeStaff: number } }
```

**Database change** (one migration generated by `db:generate`, named `0004_shop_submitted_at`):
`shops.submitted_at timestamptz NULL`. A shop with `status = 'pending'` and `submitted_at IS NULL` is a draft that is
still in the wizard. The admin Pending tab (9.2) lists only `submitted_at IS NOT NULL`. The migration back-fills
existing rows with `UPDATE shops SET submitted_at = created_at` (hand-added to the generated SQL), and the seed sets it
for every demo shop. ARCHITECTURE §7 gets one line (§6 question 1).

**Image store** (`apps/api/src/lib/cloudinary.ts`), injected through `AppDeps.imageStore` the same way as `deliverResetLink`:

```ts
interface ImageStore {
  configured: boolean;
  signUpload(p: { folder: string }): UploadSignature; // { cloudName, apiKey, timestamp, folder, allowedFormats, signature, maxBytes }
  getImage(publicId: string): Promise<{ secureUrl: string; bytes: number; format: string } | null>; // Admin API
  destroy(publicId: string): Promise<void>;
}
```

The real store wraps the `cloudinary` SDK (`utils.api_sign_request`, `api.resource`, `uploader.destroy`).
`src/test/fake-image-store.ts` keeps images in a Map, so tests can add an image of any size or format.

**`verifyImage(store, publicId, folder)`** (in `modules/uploads/service.ts`): the id must start with `${folder}/`, the
asset must exist, its format must be in `IMAGE_FORMATS`, and its size must be at most `IMAGE_MAX_BYTES`. If a check
fails, an existing asset is destroyed and 400 `INVALID_IMAGE` is thrown. On success it returns `secureUrl`, which the
API stores. A URL sent by the client is never trusted.

**Cloudinary deletes run after the DB transaction commits.** A failed `destroy` is logged as a warning and does not
fail the request, because the row is already gone. Rows with a null public id (seed images) never call Cloudinary.

---

### Task 3.1 — Cloudinary signed uploads + `<ImageUploader>`

**Requirements:** BUILDPLAN 3.1 · FR-SHOP-03 · NFR-03 (upload type and size) · ARCHITECTURE §9

**What to build:** an endpoint that signs one browser upload into the barber's own shop folder, and a client component
that checks the file, uploads it straight to Cloudinary with progress, and hands back the `publicId`.

**Files to create or change:**
- `apps/api/src/lib/cloudinary.ts`, `apps/api/src/test/fake-image-store.ts`
- `apps/api/src/modules/uploads/{routes,controller,service}.ts`, `uploads.db.test.ts`, `service.test.ts`
- `apps/api/src/config/env.ts` (+ `env.test.ts`), `apps/api/src/app.ts` (`AppDeps.imageStore`, mount `/uploads`)
- `packages/shared/src/schemas/uploads.ts`
- `apps/web/src/lib/cloudinary.ts` (`uploadToCloudinary`, `cloudinaryImageUrl`), `lib/cloudinary.test.ts`
- `apps/web/src/components/shop/image-uploader.tsx`, `image-uploader.test.tsx`
- `apps/web/next.config.mjs`: `images.remotePatterns` for `https://res.cloudinary.com/**`

**Database:** none.

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `POST /api/v1/uploads/signature` | barber with a shop | `uploadSignatureSchema` | 200 `UploadSignature` | 400 VALIDATION_ERROR, 401, 403 (customer, admin), 404 NO_SHOP, 429 RATE_LIMITED, 503 UPLOADS_UNAVAILABLE |

**Business rules:**
1. The folder is `barber-booking/shops/<shopId>/<purpose>`, built only from the caller's own shop
2. The signed parameters are `folder`, `timestamp` (seconds) and `allowed_formats=jpg,png,webp`, so Cloudinary itself
   rejects other formats. `maxBytes` is returned for the client check. Size is verified again on save (`verifyImage`)
3. Rate limit: 30 signatures per minute per user (key `req.user.id`), using the existing `createRateLimiter` helper
4. The API secret never leaves the server and is never logged

**UI — `<ImageUploader>`** (`'use client'`):
- Props: `purpose`, `label`, `currentUrl?`, `aspect: 'square' | 'wide'`, `onUploaded(publicId): Promise<void>`, `disabled?`
- A dashed drop zone that is also a real `<button>` ("Upload image", lucide `ImageUp` icon), plus a hidden
  `<input type="file" accept="image/jpeg,image/png,image/webp">`. Drag and drop is optional; the button always works
- Client checks before any request: type in the accepted list, else "Use a JPG, PNG or WebP image"; size ≤ 5 MB, else
  "This image is larger than 5 MB". Errors appear under the zone with `role="alert"` and `aria-describedby`
- Upload with `XMLHttpRequest` to `https://api.cloudinary.com/v1_1/<cloudName>/image/upload`, so a `<Progress>` bar can
  show the percent (`aria-valuenow`). A Cancel button aborts. After a successful upload the component awaits
  `onUploaded`, which is the save call, and stays busy until that settles
- States: idle (preview of the current image through `next/image`, plus "Replace"), uploading (progress, cancel), saving
  (spinner), error (message + "Try again"). A 503 `UPLOADS_UNAVAILABLE` shows "Image uploads are not set up yet" and
  disables the zone
- At 360 px the zone fills the width. The button is at least 44 px tall, with `cursor-pointer`, a focus ring and
  `motion-reduce` variants
- `cloudinaryImageUrl(url, width)` inserts `f_auto,q_auto,w_<width>` after `/upload/`. Other URLs pass through unchanged

**Edge cases:** a barber without a shop gets 404 `NO_SHOP`; the wizard only shows uploads from step 5. When Cloudinary
returns an error (for example a wrong format), its message appears under the zone. Each upload requests a fresh
signature, so Cloudinary's 1 hour signature window is never a problem.

**Tests:**
- Unit (`uploads/service.test.ts`): `signature folder uses own shop and purpose`; `verifyImage rejects id outside folder`;
  `verifyImage rejects gif`; `verifyImage rejects 6 MB and destroys it`; `verifyImage returns secure url`
- Unit (`env.test.ts`): `cloudinary vars all or none`; `cloudinary vars required in production`
- API (`uploads.db.test.ts`): `barber gets signature for gallery`; `401 without login`; `403 for customer`;
  `403 for admin`; `404 NO_SHOP before shop exists`; `400 for unknown purpose`; `503 when store not configured`;
  `429 after 30 signatures in a minute`
- UI (`image-uploader.test.tsx`): `rejects 6 MB file without a request`; `rejects gif`; `shows progress and calls
  onUploaded with publicId`; `cancel aborts upload`; `shows not-set-up message on 503`
- Web unit (`lib/cloudinary.test.ts`): `adds transform to cloudinary url`; `leaves other urls untouched`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: an image uploads straight to Cloudinary from the browser (live check with real keys)
- [ ] No file bytes pass through Express. The API secret appears in no response and no log line
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 3.2 — Shop API: create, get own, update, submit

**Requirements:** BUILDPLAN 3.2 · FR-SHOP-01, FR-SHOP-02 · ARCHITECTURE §5, §6 (ownership), §7 (default staff)

**What to build:** the owner side of the `shops` module. Creating a shop also creates the default staff row and seven
default hours rows. Submitting sends a complete shop to the admin queue.

**Files to create or change:**
- `apps/api/src/modules/shops/{routes,controller,service,repository,ownership}.ts`, `slug.ts`, `slug.test.ts`,
  `shops.db.test.ts`
- `apps/api/src/db/schema/shops.ts` (`submittedAt`), migration `0004_*`, `db/seed/run.ts` (sets `submittedAt`)
- `packages/shared/src/schemas/shop.ts`, `types/barber.ts`, `api.ts` (error codes)
- `apps/api/src/app.ts` (mount `/barber/shop`)

**Database:** `shops.submitted_at` (see shared contracts). No other change.

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `POST /api/v1/barber/shop` | barber | `createShopSchema` | 201 `MyShop` | 400, 401, 403 (customer, admin), 409 SHOP_EXISTS |
| `GET /api/v1/barber/shop` | barber (own) | — | 200 `MyShop` | 401, 403, 404 NO_SHOP |
| `PATCH /api/v1/barber/shop` | barber (own) | `updateShopSchema` | 200 `MyShop` | 400, 401, 403, 404 NO_SHOP |
| `POST /api/v1/barber/shop/submit` | barber (own) | — | 200 `MyShop` | 401, 403, 404 NO_SHOP, 409 SHOP_INCOMPLETE, 409 INVALID_SHOP_STATUS |

**Business rules:**
1. One shop per barber (`shops_owner_id_unique`). The service checks first and also maps a `23505` on that constraint
   to 409 `SHOP_EXISTS`
2. Create runs in one transaction: insert the shop (`status 'pending'`, `submitted_at null`, `timezone 'Asia/Karachi'`);
   insert staff `{ name: the owner's users.name, user_id: owner, is_active: true }`; insert 7 `shop_hours` rows with
   Monday–Saturday (weekdays 1–6) 10:00–20:00 and Sunday (0) closed. The barber edits them in the wizard (§6 question 3)
3. Slug (`slug.ts`, pure): NFKD, strip diacritics, lowercase, runs of non `[a-z0-9]` → `-`, trim dashes, cut to 120
   characters; an empty result becomes `shop`. If the slug is taken, append `-2`, `-3`… (one `slug LIKE base%` query
   finds the next free number). A `23505` on `shops_slug_unique` from two creates at once retries up to 3 times. The
   slug never changes after creation, so public links stay stable
4. PATCH updates only the keys sent. `lat` and `lng` go together. Name changes do not change the slug. PATCH works in
   every status. Editing an approved shop does not send it back for approval in v1 (§6 question 5)
5. Submit locks the shop row and checks, in this order, collecting every miss into `details.missing`: `phone`,
   `address`, `city`, `location` (lat and lng), `hours` (at least one open weekday), `services` (at least one active
   service offered by at least one active staff member). Any miss → 409 `SHOP_INCOMPLETE`
6. Submit transitions: a draft (`pending`, `submitted_at null`) becomes `pending` with `submitted_at = now()`.
   `rejected` becomes `pending` with `submitted_at = now()` and `reject_reason = null`. A pending shop that is already
   submitted, an `approved` shop and a `suspended` shop get 409 `INVALID_SHOP_STATUS`
7. `MyShop` is built from explicit columns. `hours` is sorted by weekday and `photos` by `sort_order`. Photos include
   admin-hidden ones with `isHidden`, so the owner sees them flagged. `counts` comes from two `count(*)` queries
8. Clients cannot set `status`, `slug`, `owner_id`, `avg_rating`, `review_count`, `approved_at` or `submitted_at`.
   `.strict()` rejects them with 400

**Edge cases:** a deactivated barber still holds a valid access token for up to 15 minutes, which is accepted (same rule
as Phase 2). Two tabs creating a shop at once give one 201 and one 409 `SHOP_EXISTS`. A name written in Urdu script
gives the slug `shop`, then `shop-2`, and so on.

**Tests:**
- Unit (`slug.test.ts`): `slugifies name with spaces and symbols`; `strips diacritics`; `falls back to shop`;
  `cuts to 120 chars without trailing dash`; `nextFreeSlug picks -3 when base and -2 exist`
- API (`shops.db.test.ts`): `barber creates shop as pending draft`; `create adds owner staff and 7 hours rows`;
  `second create returns 409 SHOP_EXISTS`; `parallel creates give one 201 and one 409`; `duplicate name gets -2 slug`;
  `401 without login`; `403 for customer`; `403 for admin`; `GET returns 404 NO_SHOP before create`;
  `GET returns own shop with hours and counts`; `PATCH updates address and pin`; `PATCH rejects lat without lng`;
  `PATCH rejects status field`; `barber B cannot read or change barber A's shop` (B's GET and PATCH answer 404 NO_SHOP and
  A's row is unchanged); `submit lists every missing field`; `submit moves draft to pending with submitted_at`;
  `submit moves rejected to pending and clears reason`; `submit on approved returns 409 INVALID_SHOP_STATUS`;
  `response never contains password hash or public ids`
- Seed test: `every seeded shop has submitted_at`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: a barber can only edit their own shop, with 403 tests for customer and admin and an
      isolation test between two barbers
- [ ] Every new shop has exactly one owner staff row and 7 hours rows
- [ ] `db:generate` shows no drift after the migration. `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 3.3 — Nominatim geocoding + manual pin (P2)

**Requirements:** BUILDPLAN 3.3 · FR-SHOP-01 (map pin) · ARCHITECTURE §2 (Nominatim: 1 request per second, User-Agent)

**What to build:** a barber-only geocoding proxy with a global throttle of 1 request per second and an in-memory cache,
plus a `<LocationPicker>` with a draggable Leaflet pin and number inputs as the alternative to dragging.

**Files to create or change:**
- `apps/api/src/lib/geocode.ts`, `lib/geocode.test.ts`
- `apps/api/src/modules/geocode/{routes,controller,service}.ts`, `geocode.db.test.ts`
- `apps/api/src/config/env.ts` (`NOMINATIM_USER_AGENT`, `GEOCODE_COUNTRY_CODES`)
- `apps/web/src/components/map/location-picker.tsx` (client), `location-picker-map.tsx` (loaded with `next/dynamic`,
  `ssr: false`), `location-picker.test.tsx`

**Database:** none. The pin is saved through `PATCH /barber/shop`.

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `GET /api/v1/geocode?q=` | barber | query `{ q: string, trimmed, 3–300 chars }` | 200 `{ results: GeocodeResult[] }`, 0–5 items `{ lat, lng, displayName }` | 400, 401, 403 (customer, admin), 429, 503 GEOCODE_UNAVAILABLE |

**Business rules:**
1. `lib/geocode.ts` calls `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=<GEOCODE_COUNTRY_CODES>&q=…`
   with the header `User-Agent: <NOMINATIM_USER_AGENT>` and a 5 s timeout (`AbortSignal.timeout`)
2. One shared promise queue keeps upstream calls at least 1000 ms apart across all users (Nominatim policy)
3. Cache: a `Map` keyed by the lower-cased, trimmed query, with a 24 h TTL and at most 500 entries (oldest dropped
   first). Empty results are cached too. No Redis (CLAUDE.md §4)
4. Per-user rate limit of 20 per minute. An upstream error, a non-200 answer or a timeout → 503 `GEOCODE_UNAVAILABLE`,
   which is never cached
5. The UI geocodes only when the barber clicks "Find on map", because Nominatim forbids autocomplete-style use
6. The geocoder is injected (`AppDeps.geocoder`) so API tests never call Nominatim

**UI — `<LocationPicker value onChange address area city>`** where `value` is `{ lat, lng } | null`:
- The "Find on map" button joins address, area and city and calls the endpoint. One result moves the pin. Several
  results show a short radio list of `displayName` to pick from. No result shows "We couldn't find that address. Drag
  the pin or enter the coordinates." A 503 shows "Map search is unavailable right now. Drag the pin or enter the
  coordinates."
- Map: react-leaflet with OSM tiles and the required attribution, 280 px tall (240 px below 640 px width), centred on
  Lahore (31.5204, 74.3587) at zoom 12 when there is no pin. The marker is an `L.divIcon` holding a lucide `MapPin` in
  `text-brand`, which avoids Leaflet's broken default icon paths under bundlers. Dragging the pin or clicking the map
  moves it
- Alternative to dragging (WCAG 2.2 dragging movements): two labelled number inputs, Latitude and Longitude (6
  decimals), always visible under the map and kept in sync with the pin
- The map has `aria-label="Shop location map"`, shows a skeleton while Leaflet loads, and is not a keyboard trap

**Edge cases:** when Nominatim is down, the manual pin still works and saving is not blocked. A pin outside Pakistan is
allowed, because the country filter only applies to search. Many barbers at once queue behind the throttle, and the
5 s timeout bounds the wait.

**Tests:**
- Unit (`geocode.test.ts`, fake `fetch` and fake timers): `sends user agent and country filter`; `second call waits 1 s`;
  `returns cached result without fetch`; `caches empty results`; `maps timeout to GeocodeUnavailable`;
  `evicts oldest beyond 500 entries`
- API (`geocode.db.test.ts`, fake geocoder): `barber gets results`; `400 for 2-char query`; `401`; `403 for customer`;
  `403 for admin`; `503 when upstream fails`
- UI (`location-picker.test.tsx`, map mocked): `typing coordinates calls onChange`; `single result moves pin`;
  `several results show a choice`; `503 shows manual fallback message`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: saving an address fills the map pin, and the user can drag it (live check)
- [ ] Never more than 1 upstream request per second (unit test). The coordinates can be set without dragging
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 3.4 — Hours and time off API

**Requirements:** BUILDPLAN 3.4 · FR-SHOP-04, FR-SHOP-05 · NFR-14 · ARCHITECTURE §7, §8 (inputs to the slot engine)

**What to build:** replace the 7 weekly hours rows in one call, and list, create and delete time off for the whole
shop or for one staff member.

**Files to create or change:**
- `apps/api/src/modules/availability/{routes,controller,service,repository}.ts`, `availability.db.test.ts`,
  `time-off.ts` (pure overlap helper), `time-off.test.ts`
- `packages/shared/src/schemas/availability.ts` (+ tests)

**Database:** none. `shop_hours` and `time_off` already exist with their checks.

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `GET /api/v1/barber/shop/hours` | barber (own) | — | 200 `{ hours: ShopHoursDay[] }` | 401, 403, 404 NO_SHOP |
| `PUT /api/v1/barber/shop/hours` | barber (own) | `putShopHoursSchema` | 200 `{ hours }` | 400, 401, 403, 404 NO_SHOP |
| `GET /api/v1/barber/time-off` | barber (own) | `timeOffQuerySchema` | 200 `{ data: TimeOffItem[] }` | 400, 401, 403, 404 NO_SHOP |
| `POST /api/v1/barber/time-off` | barber (own) | `createTimeOffSchema` | 201 `{ timeOff: TimeOffItem, overlappingBookings: number }` | 400, 401, 403, 403 NOT_OWNER (staff of another shop), 404 NO_SHOP / NOT_FOUND, 409 TIME_OFF_OVERLAP |
| `DELETE /api/v1/barber/time-off/:id` | barber (own) | params `{ id: uuid }` | 204 | 401, 403, 403 NOT_OWNER, 404 |

**Business rules:**
1. Hours are shop-local wall-clock times `HH:mm`, stored as `time`. Closing after midnight is not supported. PUT upserts
   all 7 rows in one transaction (`ON CONFLICT (shop_id, weekday) DO UPDATE`)
2. Time off instants arrive as ISO date-times with an offset and are stored in UTC. The UI converts shop-local input
   with `date-fns-tz` `fromZonedTime(…, shop.timezone)`
3. `endsAt` must be in the future (400 `VALIDATION_ERROR`, message "Time off must end in the future"), and `startsAt`
   must be within 365 days
4. Overlap rule, checked inside a transaction after `lockShop`: ranges `[a,b)` and `[c,d)` overlap when `a < d && c < b`.
   A new entry conflicts with an existing one when they overlap **and** they have the same `staff_id` or either one is
   shop-wide. A conflict → 409 `TIME_OFF_OVERLAP` with `details.conflictId`. Touching ranges (end equals start) do not
   conflict
5. `staffId` must belong to the shop (`assertOwned`). An inactive staff member may still get time off
6. `overlappingBookings` counts `pending` and `confirmed` bookings in the range (all staff for shop-wide time off,
   otherwise that staff member). The time off is still saved. Cancelling those bookings is the barber's job in Phase 6
7. `GET` returns entries with `ends_at > now()` by default, sorted by `starts_at`. `from` and `to` are shop-local dates.
   Each item includes `staffName`, which is null for shop-wide time off
8. `DELETE` is a hard delete, because time off has no history value

**Edge cases:** PUT with weekday 3 twice → 400. All 7 days closed is valid here, but submit (3.2) then reports `hours`.
Time off already in progress can be deleted.

**Tests:**
- Unit (`time-off.test.ts`): `overlap true for partial overlap`; `touching ranges do not overlap`; `staff entry
  conflicts with shop-wide`; `different staff do not conflict`
- Shared schema tests: `rejects closesAt before opensAt`; `closed day must have null times`; `requires each weekday
  once`; `rejects time off longer than 90 days`
- API (`availability.db.test.ts`): `PUT replaces all 7 rows`; `PUT rejects closes_at not after opens_at`; `PUT rejects
  6 rows`; `401`; `403 for customer`; `403 for admin`; `create shop-wide time off`; `create staff time off`;
  `overlapping time off rejected with 409`; `touching time off accepted`; `time off in the past rejected`; `staff of
  another shop returns 403 NOT_OWNER`; `reports overlapping bookings count`; `delete own time off`; `delete other
  shop's time off returns 403 NOT_OWNER`; `list hides past entries by default`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: `closes_at > opens_at` is validated, and overlapping time off is rejected
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 3.5 — Services CRUD

**Requirements:** BUILDPLAN 3.5 · FR-SHOP-06 · SRS page `/barber/services` (add, edit, reorder, hide)

**What to build:** CRUD and reorder for the shop's services, plus a public categories list for the category select.

**Files to create or change:**
- `apps/api/src/modules/services/{routes,controller,service,repository}.ts`, `services.db.test.ts`
- `apps/api/src/modules/categories/{routes,controller,repository}.ts`, `categories.db.test.ts`
- `packages/shared/src/schemas/catalog.ts` (+ tests)

**Database:** none.

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `GET /api/v1/categories` | public | — | 200 `{ data: Category[] }` (active ones, by `sort_order`) | — |
| `GET /api/v1/barber/services` | barber (own) | — | 200 `{ data: ServiceItem[] }` | 401, 403, 404 NO_SHOP |
| `POST /api/v1/barber/services` | barber (own) | `createServiceSchema` | 201 `ServiceItem` | 400, 401, 403, 403 NOT_OWNER (`staffIds`), 404 |
| `PATCH /api/v1/barber/services/:id` | barber (own) | `updateServiceSchema` | 200 `ServiceItem` | 400, 401, 403, 403 NOT_OWNER, 404 |
| `DELETE /api/v1/barber/services/:id` | barber (own) | — | 204 | 401, 403, 403 NOT_OWNER, 404, 409 SERVICE_IN_USE |
| `PUT /api/v1/barber/services/order` | barber (own) | `reorderSchema` | 200 `{ data: ServiceItem[] }` | 400, 401, 403, 403 NOT_OWNER, 404 |

`ServiceItem = { id, name, description, categoryId, categoryName, durationMin, price, isActive, sortOrder, staffIds }`.
`price` is a number with 2 decimals (PKR).

**Business rules:**
1. Lists include inactive services, because the owner must see hidden ones. Order is `sort_order`, then `name`
2. New services go last (`max(sort_order) + 1`). With `staffIds`, only those staff are assigned (all must be in the own
   shop). Without it, every active staff member is assigned, so a new service is bookable at once (§6 question 4)
3. `categoryId` must be an active category, else 400 `VALIDATION_ERROR` with `details.fieldErrors.categoryId`
4. Hiding is `PATCH { isActive: false }`. Hidden services stay out of public pages and slots (Phases 4–5)
5. DELETE: if any `booking_services` row references the service → 409 `SERVICE_IN_USE` with the message "This service
   has bookings. Hide it instead." Otherwise a hard delete, and its `staff_services` rows cascade
6. Reorder: `ids` must be exactly the shop's set of service ids. Missing or extra ids → 400; an id of another shop →
   403 `NOT_OWNER`. Sets `sort_order` to each id's index in one transaction

**Tests:**
- API (`services.db.test.ts`): `create service assigns all active staff`; `create with staffIds assigns only those`;
  `create rejects duration 7`; `create rejects price with 3 decimals`; `create rejects inactive category`; `list
  includes hidden services`; `patch hides service`; `delete unbooked service`; `delete booked service returns 409
  SERVICE_IN_USE`; `reorder sets sort order`; `reorder with missing id returns 400`; `401`; `403 for customer`; `403 for
  admin`; `patch other shop's service returns 403 NOT_OWNER`; `delete other shop's service returns 403 NOT_OWNER`;
  `unknown id returns 404`
- API (`categories.db.test.ts`): `lists active categories in order without login`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: CRUD works, with 403 tests for both role and ownership
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 3.6 — Staff CRUD + staff services (P2)

**Requirements:** BUILDPLAN 3.6 · FR-SHOP-07 · ARCHITECTURE §7 (every shop keeps at least one staff row)

**What to build:** CRUD for staff with a photo and the services each one offers.

**Files to create or change:**
- `apps/api/src/modules/staff/{routes,controller,service,repository}.ts`, `staff.db.test.ts`

**Database:** none.

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `GET /api/v1/barber/staff` | barber (own) | — | 200 `{ data: StaffMember[] }` | 401, 403, 404 NO_SHOP |
| `POST /api/v1/barber/staff` | barber (own) | `createStaffSchema` | 201 `StaffMember` | 400, 400 INVALID_IMAGE, 401, 403, 403 NOT_OWNER (`serviceIds`), 404 |
| `PATCH /api/v1/barber/staff/:id` | barber (own) | `updateStaffSchema` | 200 `StaffMember` | 400, 401, 403, 403 NOT_OWNER, 404, 409 LAST_STAFF |
| `DELETE /api/v1/barber/staff/:id` | barber (own) | — | 204 | 401, 403, 403 NOT_OWNER, 404, 409 OWNER_STAFF / STAFF_IN_USE / LAST_STAFF |

`StaffMember = { id, name, photoUrl, isActive, isOwner, serviceIds, services: { id, name }[] }`.

**Business rules:**
1. `serviceIds` replaces the staff member's whole service set (delete and insert in one transaction). All ids must be
   services of the own shop
2. `photoPublicId` is checked with `verifyImage` in the `…/staff` folder. Replacing a photo destroys the old asset after
   commit; `null` removes the photo and destroys its asset
3. Deactivating (`isActive: false`) or deleting the last active staff member → 409 `LAST_STAFF`, checked after `lockShop`
4. The owner's row (`user_id` set) cannot be deleted → 409 `OWNER_STAFF`. It can be renamed, and deactivated while
   another active staff member exists
5. DELETE of a staff member that bookings reference → 409 `STAFF_IN_USE` ("This barber has bookings. Deactivate them
   instead."). Otherwise a hard delete: `staff_services` and staff time off cascade, then the photo is destroyed
6. Lists show active staff first, then sort by name

**Tests:**
- API (`staff.db.test.ts`): `create staff with services`; `list shows each member's services`; `patch replaces service
  set`; `deactivate last active staff returns 409 LAST_STAFF`; `delete owner staff returns 409 OWNER_STAFF`; `delete
  booked staff returns 409 STAFF_IN_USE`; `delete unbooked staff`; `photo outside staff folder returns 400
  INVALID_IMAGE`; `replacing photo destroys old asset`; `serviceIds of another shop return 403 NOT_OWNER`; `401`; `403
  for customer`; `403 for admin`; `patch other shop's staff returns 403 NOT_OWNER`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: the staff list shows each member's services
- [ ] A shop can never end up with zero active staff
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 3.7 — Logo, cover and gallery photos

**Requirements:** BUILDPLAN 3.7 · FR-SHOP-03 · ARCHITECTURE §9

**What to build:** save and remove the logo and the cover; add, delete and reorder gallery photos (max 10). Every
delete also removes the Cloudinary asset.

**Files to create or change:**
- `apps/api/src/modules/photos/{routes,controller,service,repository}.ts`, `photos.db.test.ts`

**Database:** none. `shops.logo_*`, `shops.cover_*` and `shop_photos` already exist.

**API contract:**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `PUT /api/v1/barber/shop/logo` | barber (own) | `savedImageSchema` | 200 `MyShop` | 400 INVALID_IMAGE, 401, 403, 404 NO_SHOP, 503 UPLOADS_UNAVAILABLE |
| `DELETE /api/v1/barber/shop/logo` | barber (own) | — | 200 `MyShop` | 401, 403, 404 NO_SHOP |
| `PUT /api/v1/barber/shop/cover` | barber (own) | `savedImageSchema` | 200 `MyShop` | same as logo |
| `DELETE /api/v1/barber/shop/cover` | barber (own) | — | 200 `MyShop` | same as logo delete |
| `POST /api/v1/barber/shop/photos` | barber (own) | `savedImageSchema` | 201 `ShopPhoto` | 400 INVALID_IMAGE, 401, 403, 404, 409 PHOTO_LIMIT, 409 CONFLICT, 503 |
| `DELETE /api/v1/barber/shop/photos/:id` | barber (own) | params `{ id: uuid }` | 204 | 401, 403, 403 NOT_OWNER, 404 |
| `PUT /api/v1/barber/shop/photos/order` | barber (own) | `reorderSchema` | 200 `{ data: ShopPhoto[] }` | 400, 401, 403, 403 NOT_OWNER, 404 |

**Business rules:**
1. Each save calls `verifyImage` with the purpose folder (`logo`, `cover`, `gallery`) and stores `secure_url` and `public_id`
2. Replacing a logo or cover destroys the previous asset after commit, unless its public id is null (seed image)
3. Gallery add: `lockShop`, then count all `shop_photos` of the shop, hidden ones included. With 10 already → 409
   `PHOTO_LIMIT` ("A shop can have up to 10 photos. Delete one first.") and the just-uploaded asset is destroyed. A new
   photo goes last
4. Delete removes the row, then destroys the asset. An owner can delete a photo that an admin has hidden
5. Saving the same `publicId` twice as a gallery photo → 409 `CONFLICT`, checked in the service

**Tests:**
- API (`photos.db.test.ts`, fake image store): `save logo stores secure url`; `replace cover destroys old asset`; `seed
  cover without public id is replaced without destroy`; `add 10 photos then 11th returns 409 PHOTO_LIMIT and destroys
  upload`; `parallel 10th and 11th give one 201 and one 409`; `delete photo removes cloudinary asset`; `cloudinary
  destroy failure still returns 204 and logs warning`; `reorder photos`; `gif returns 400 INVALID_IMAGE`; `public id
  from another shop folder returns 400 INVALID_IMAGE`; `401`; `403 for customer`; `403 for admin`; `delete other shop's
  photo returns 403 NOT_OWNER`

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: the 10-photo limit is enforced, also under concurrency
- [ ] Deleting a photo, logo or cover removes it from Cloudinary (fake store test and one live check)
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 3.8 — `/barber/onboarding` wizard

**Requirements:** BUILDPLAN 3.8 · FR-SHOP-01–06 · SRS page `/barber/onboarding` · NFR-10, NFR-11

**What to build:** a six-step client wizard that saves after every step, resumes where the barber left off, and ends
with submit for approval. The editor components it uses are the same ones the 3.9 pages use.

**Files to create or change:**
- `apps/web/src/app/barber/onboarding/page.tsx` (server shell: metadata `robots: { index: false }`, renders the wizard)
- `apps/web/src/components/barber/onboarding/onboarding-wizard.tsx`, `wizard-stepper.tsx`, `step-review.tsx`
- Shared editors, created in this task and reused in 3.9: `components/barber/shop-details-form.tsx`,
  `address-form.tsx`, `hours-editor.tsx`, `services-manager.tsx`, `service-dialog.tsx`, `photo-manager.tsx`
- `apps/web/src/lib/onboarding.ts` (`onboardingStep(shop)`, pure), `onboarding.test.ts`, `onboarding-wizard.test.tsx`
- `apps/web/src/lib/queries/barber.ts`: TanStack hooks `useMyShop`, `useCreateShop`, `useUpdateShop`, `useSubmitShop`,
  and hooks for hours, services, staff, photos, time off and `useCategories`. Query keys start with `['barber', …]`

**UI:**
- Layout: a centred `max-w-2xl` column, no sidebar. A header with the Playfair title "Set up your shop" and the stepper.
  From 768 px the stepper shows six labelled steps (Details, Address, Hours, Services, Photos, Submit), with a check
  icon on finished steps. Below 768 px it shows "Step 2 of 6 · Address" with a `<Progress>`. The current step has
  `aria-current="step"`
- The step lives in the URL (`?step=2`) and changes with `router.push`, so browser Back works. A step beyond the first
  unfinished one redirects to that one
- Step 1, Details: name, description (textarea with a character counter), phone. Continue → `POST /barber/shop` the
  first time, `PATCH` after that
- Step 2, Address: address, area, city and `<LocationPicker>`. Continue → `PATCH`. Without a pin it shows the inline
  error "Set your shop's location on the map"
- Step 3, Hours: `<HoursEditor>` prefilled with the defaults, with a "Copy Monday to all weekdays" button. Continue →
  `PUT hours`
- Step 4, Services: `<ServicesManager>` (list plus add dialog). Continue stays disabled until there is one active
  service, and helper text says why
- Step 5, Photos: `<PhotoManager>` (logo, cover, gallery). This step is optional: "Skip for now" is a secondary button.
  When uploads are unavailable the step says so and offers only Continue
- Step 6, Submit: read-only summary cards for every step, each with an "Edit" link. "Submit for approval" (brand
  button) → `POST /barber/shop/submit`. A `SHOP_INCOMPLETE` answer shows a focusable error summary (`role="alert"`,
  focus moves to it) that lists each missing item as a link to its step. Success shows the toast "Shop submitted for
  approval" and calls `router.replace('/barber')`
- Every Continue button shows a spinner and is disabled while saving. Server field errors (`details.fieldErrors`) appear
  under their fields. Going back never loses saved data
- `onboardingStep(shop)`: no shop → 1; missing address, city or pin → 2; no active service → 4 when the barber has
  reached step 4 before (stored in `sessionStorage`), else 3; otherwise 5. A shop with `submitted_at` set redirects to
  `/barber`. Hours always exist (defaults), so step 3 never blocks the resume logic
- Loading: a skeleton of the stepper and a form. A failed shop load shows an alert with Retry
- At 360 px: one column, and a sticky bottom action bar with Back and Continue, each at least 44 px tall. Content has
  bottom padding so the bar never covers it

**Edge cases:** a barber with a submitted shop who opens `/barber/onboarding` goes to `/barber`. A rejected shop is
fixed with the dashboard editors and resubmitted from the banner, not through the wizard. Refreshing in the middle of
a step reloads the saved data.

**Tests:**
- Unit (`onboarding.test.ts`): `no shop is step 1`; `shop without pin is step 2`; `shop with pin and no services is step
  3`; `shop with services is step 5`; `submitted shop returns done`
- UI (`onboarding-wizard.test.tsx`, API mocked): `step 1 creates shop and moves to step 2`; `step 2 blocks continue
  without pin`; `step 4 continue disabled without active service`; `submit shows missing items as links`; `submit
  success redirects to /barber`; `step beyond progress redirects back`
- UI (`hours-editor.test.tsx`, `service-dialog.test.tsx`, `photo-manager.test.tsx`): see 3.9, written in this task

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: a new barber completes setup, and the shop is `pending` with `submitted_at` set (live check
      with a freshly registered barber at 360 px and 1440 px)
- [ ] Every step works with the keyboard only, including the map step through the coordinate inputs
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

---

### Task 3.9 — Barber layout and editor pages

**Requirements:** BUILDPLAN 3.9 · FR-SHOP-01–07 · SRS pages `/barber/shop`, `/services`, `/staff`, `/hours`,
`/settings` · ARCHITECTURE §12 (sidebar layout)

**What to build:** the barber sidebar layout with a shop status banner, five editor pages built from the 3.8
components, and a change-password endpoint and form for `/barber/settings`.

**Files to create or change:**
- Move `apps/web/src/app/barber/page.tsx` to `app/barber/(dashboard)/page.tsx`. It stays a placeholder for 6.5, now
  inside the layout
- `app/barber/(dashboard)/layout.tsx` (server, metadata noindex) renders `components/barber/barber-shell.tsx` (client).
  The shell is client-side because server-side `apiFetch` does not forward the browser's cookies
- `app/barber/(dashboard)/{shop,services,staff,hours,settings}/page.tsx`
- `components/barber/barber-sidebar.tsx`, `shop-status-banner.tsx`, `staff-manager.tsx`, `staff-dialog.tsx`,
  `booking-rules-form.tsx`, `time-off-list.tsx`, `time-off-dialog.tsx`, `change-password-form.tsx` (+ tests below)
- API: `POST /api/v1/auth/change-password` in `modules/auth` (routes, controller, service, `auth.db.test.ts`), and
  `changePasswordSchema` in `packages/shared/src/schemas/auth.ts`

**API contract (new route):**

| Method & path | Auth / roles | Request (Zod) | Success | Errors |
|---|---|---|---|---|
| `POST /api/v1/auth/change-password` | any logged-in role | `{ currentPassword: string 1–72, newPassword: passwordSchema }`, refine: new differs from current | 200 `{ message }` + new auth cookies | 400 VALIDATION_ERROR, 400 WRONG_PASSWORD, 401, 429 |

Rules: verify the current password with bcrypt. In one transaction, update the hash, call `revokeAllForUser`, and issue
a new session with fresh cookies. Other devices are logged out and this one stays in. Rate limit: 10 per minute per
user. There is no 403 case, because every role may change its own password. The user id comes only from the token, and
a test proves another user's password is untouched.

**UI — layout (`barber-shell.tsx`):**
- shadcn `Sidebar` (`collapsible="offcanvas"`) in `bg-primary text-primary-foreground`. Below 1024 px it becomes a
  `Sheet`, opened by a menu button (`aria-label="Open menu"`) in a slim top bar. Items with lucide icons: Dashboard
  (`LayoutDashboard`), Shop profile (`Store`), Services (`Scissors`), Staff (`Users`), Hours & time off (`Clock`),
  Settings (`Settings`). The active item uses `text-brand` and `aria-current="page"`. The footer shows the shop name, a
  status badge and the user menu with Log out
- `useMyShop()` drives the shell. `NO_SHOP`, or a shop with `submitted_at` null, triggers
  `router.replace('/barber/onboarding')`. Loading shows a sidebar skeleton and a content skeleton. An error shows an
  alert with Retry
- `<ShopStatusBanner>` sits above every page's content. Colour is never the only signal; each banner has an icon and text:
  - pending and submitted: `bg-warning text-warning-foreground`, `Hourglass` icon, "Your shop is waiting for approval.
    Customers can't see it yet."
  - rejected: `bg-destructive text-white`, `CircleAlert` icon, "Your shop was not approved: <reason>. Fix the details
    and resubmit.", with a "Resubmit for approval" button that calls submit and lists `SHOP_INCOMPLETE` items as links
  - suspended: `bg-destructive text-white`, `Ban` icon, "Your shop is suspended. Contact support." No action
  - approved: no banner
- Page content is `max-w-5xl`, with the page title in Playfair Display and sections as `Card` (`rounded-xl shadow-sm`)

**UI — pages:**
- `/barber/shop`: Card "Details" (`<ShopDetailsForm>`), Card "Address and location" (`<AddressForm>` with
  `<LocationPicker>`), Card "Logo and cover" and Card "Gallery" (`<PhotoManager>`). The gallery is a grid of up to 10
  thumbnails (`aspect-[4/3]`), each with Delete (alert dialog) and Move left / Move right buttons as the reorder
  control. A counter shows "7 of 10 photos", and the uploader is hidden at 10. Each card saves on its own with a Save
  button and a success toast
- `/barber/services`: `<ServicesManager>`. From 768 px a table (Name, Category, Duration, Price in `tabular-nums` such
  as "PKR 1,200", a Visible switch, actions). Below 768 px stacked cards. Add and Edit open a `Dialog`
  (`service-dialog.tsx`: name, category select, duration select from 5 to 480 in steps of 5 shown as "45 min", price
  input with a "PKR" prefix, description, Visible switch). Move up / Move down buttons reorder, so no control is
  drag-only. Delete opens an alert dialog, and on `SERVICE_IN_USE` the dialog offers "Hide instead". Empty state:
  `Scissors` icon, "No services yet", and an Add service button
- `/barber/staff`: `<StaffManager>` cards (photo or initials avatar, name, "Owner" badge, service badges, Active switch).
  The Add/Edit dialog has name, photo (`<ImageUploader purpose="staff">`) and service checkboxes with "Select all".
  `LAST_STAFF`, `OWNER_STAFF` and `STAFF_IN_USE` show their API message in the dialog or a toast. There is no empty
  state, because the owner row always exists
- `/barber/hours`: Card "Weekly hours" (`<HoursEditor>`: 7 rows starting Monday, each with an Open switch and two native
  `<input type="time">`; closed rows show "Closed"; "Copy Monday to all weekdays"; an inline error per row). Card
  "Booking rules" (`<BookingRulesForm>`: Auto-confirm switch with helper text; Minimum notice select with 0, 30 min,
  1 h, 2 h, 4 h, 12 h, 24 h, 48 h; "Book up to N days ahead" number input 1–365) saves through `PATCH /barber/shop`.
  Card "Time off" (`<TimeOffList>`): upcoming entries with the scope "Whole shop" or the staff name, dates in the shop
  time zone as `DD MMM YYYY, h:mm a`, and Delete. Add opens `<TimeOffDialog>` with a scope select, an All day switch
  (a date range becomes 00:00 of the first day to 00:00 after the last day, in the shop time zone), start and end date
  and time, and a reason. When `overlappingBookings > 0`, a warning toast says "You have N bookings in this period.
  Manage them from Bookings." Empty state: "No upcoming time off"
- `/barber/settings`: Card "Account" (name, email and role, read-only) and Card "Change password"
  (`<ChangePasswordForm>`: current, new and confirm fields using `PasswordInput` from Phase 2). Success shows the toast
  "Password changed. Other devices were logged out."
- Every form uses React Hook Form with the shared Zod schemas, labels above inputs, errors under fields with
  `aria-describedby`, a Save button disabled while pending, and `sonner` toasts. Mutations invalidate `['barber', 'shop']`
  and the matching list key
- Every page works at 360, 768, 1024 and 1440 px with no horizontal scroll. Touch targets are at least 44 px. Colours
  come only from tokens, never raw hex

**Tests:**
- API (`auth.db.test.ts`): `change password with correct current password`; `wrong current password returns 400
  WRONG_PASSWORD`; `change password revokes other refresh tokens and keeps this session`; `new password equal to
  current returns 400`; `change password leaves other users untouched`; `401 without login`
- UI: `barber-sidebar.test.tsx` (`marks active link with aria-current`; `opens sheet from menu button on mobile`);
  `shop-status-banner.test.tsx` (`pending shows waiting message`; `rejected shows reason and resubmit`; `suspended has
  no action`; `approved renders nothing`); `barber-shell.test.tsx` (`redirects to onboarding on NO_SHOP`; `redirects
  draft shop to onboarding`); `hours-editor.test.tsx` (`shows error when closing before opening`; `copy Monday fills
  weekdays`); `service-dialog.test.tsx` (`submits duration and price`; `shows hide instead on SERVICE_IN_USE`);
  `photo-manager.test.tsx` (`hides uploader at 10 photos`; `move right reorders`); `time-off-dialog.test.tsx` (`all day
  converts to shop time zone midnight`; `shows overlap error`); `change-password-form.test.tsx` (`shows wrong password
  error under current field`)

**Acceptance criteria:**
- [ ] BUILDPLAN *Done when*: every editor works and saves (live check of each page)
- [ ] The banner shows the right message for pending, rejected (with the reason) and suspended shops
- [ ] BUILDPLAN *Definition of done*: loading, empty and error states, and every page works at 360 px
- [ ] `npm run lint`, `npm run typecheck`, `npm test` pass

## 5. Implementation order

1. **3.2** first: the shop row, `getOwnShop`, the error codes, the shared schemas and the `submitted_at` migration are
   used by every other task
2. **3.1** next, because 3.6 and 3.7 verify images through the image store
3. **3.3** (API and `<LocationPicker>`): P2, but the wizard's address step needs it. It has no other dependencies, so
   building it here keeps BUILDPLAN order
4. **3.4**, then **3.5**, then **3.6** (API only). 3.6 needs the services from 3.5
5. **3.7**, which needs 3.1 and 3.2
6. **3.8**: the shared editor components first, then the wizard
7. **3.9**: layout, banner, the remaining editors, pages, and change-password

One commit per task in BUILDPLAN order: `feat(<area>): 3.x <short title>`.

## 6. Risks and open questions

| # | Question or risk | Proposed answer | Needs human? |
|---|---|---|---|
| 1 | The wizard creates the shop at step 1, so an unfinished shop would show up in the admin Pending list | Add `shops.submitted_at` (nullable, back-filled for existing rows). Draft = pending + null. Phase 9 lists only submitted shops | **Yes** (schema change) |
| 2 | ARCHITECTURE §9 says the signature endpoint is "barber/admin". Admins have no shop folder and no upload need until Phase 9 or 10 | Barber only in Phase 3. The phase that needs admin uploads adds its own folder rule. Update ARCHITECTURE §9 | **Yes** |
| 3 | A new shop needs hours before the wizard's hours step | Create Monday–Saturday 10:00–20:00 and Sunday closed; the barber edits them in step 3 | Yes (confirm the defaults) |
| 4 | A new service with no staff assigned would be unbookable | Assign new services to every active staff member unless `staffIds` is given | No |
| 5 | Should editing an approved shop send it back for approval? | No in v1. Admins can still suspend (9.2) | **Yes** |
| 6 | `/barber/settings` needs a password-change API that BUILDPLAN never lists | Add `POST /auth/change-password` in 3.9. Notification settings come with Phase 8, name and phone editing with `/account/profile` | **Yes** |
| 7 | Deleting services or staff that bookings use would break history (`restrict` foreign keys) | 409 `SERVICE_IN_USE` or `STAFF_IN_USE`, and the UI offers hide or deactivate instead | No |
| 8 | Time off over existing bookings | Save it and report `overlappingBookings`. Phase 6 lets the barber cancel those bookings | No |
| 9 | The server-side image check uses the Cloudinary Admin API, which has an hourly limit on the free plan | One call per saved image is far below the limit for a demo. Check the current limit on the Cloudinary pricing page during 3.1 | No |
| 10 | SRS `/barber/staff` mentions "set their days" | v1 has no per-staff weekly schedule. Staff absences are staff time off. A later phase can add `staff_hours` | **Yes** |
| 11 | Orphan Cloudinary uploads (uploaded but never saved, or a failed destroy) | Logged and accepted. Phase 11 may add a sweep | No |

## 7. Phase verification checklist

- [ ] Every in-scope task meets its acceptance criteria
- [ ] BUILDPLAN *Definition of done* holds for every task (Zod, role and ownership checks, 403 tests, states, 360 px)
- [ ] Live end-to-end check (M1): register a new barber → finish the wizard with a real Cloudinary upload and a geocoded
      pin → the shop is `pending` with `submitted_at` → every editor page saves → the banner shows pending
- [ ] ARCHITECTURE §7 (`submitted_at`), §9 (barber-only signature) and §13 (env vars) updated, with MEMORY decisions logged
- [ ] MEMORY.md tracker, pipeline and session log updated. M1 is ticked after the review
- [ ] No secrets committed. New env vars are in `.env.example`

## 8. Implementation notes

Deviations from this spec, with reasons. Commits: `a7e00f1` (3.2), `41491b5` (3.1), `8d2ddf0` (3.3), `b66bbf9` (3.4),
`8bf2352` (3.5), `979bce7` (3.6), `4693701` (3.7), `0af9eae` (3.8), `a5f7d07` (3.9).

**Cross-phase fix (auth, ARCHITECTURE §6 updated).** The change-password test showed that a refresh token ended
*without a successor* (logout, password change, reset) counted as token theft: a stale device refreshing after a
password change revoked every session, including the one that changed it. `refresh` now treats such a token as plain
401; only a *rotated* token (`replaced_by_id` set) outside the 30 s interval counts as reuse. All Phase 2 auth tests
still pass. This also settles part of the Phase 2 review note about false theft warnings after logout or reset.

**Structure**
- Photos live in their own `modules/photos` (spec allowed either). Categories got routes, controller and repository
- `GET /categories` tests sit in `services.db.test.ts` (they share the test categories); change-password tests are in
  their own `auth/change-password.db.test.ts` instead of `auth.db.test.ts`
- Geocoding has a controller but no service file: it has no business rules beyond calling the injected geocoder
- `AppDeps` also takes `geocoder`, so API tests never call Nominatim. One geocoder per process, so the 1 request/s
  queue and the cache are shared
- `createRateLimiter` gained `byUser` (key `user:<id>`) for the per-user limits of uploads, geocoding and
  change-password
- Barber routes share one guard router in `app.ts` (`authenticate` + `authorize('barber')` + `no-store`)
- Shared `idParamsSchema` added to `availability.ts`; `ListResponse<T>` added to the barber types

**Behaviour**
- Submit checks status first (`INVALID_SHOP_STATUS`) and only then lists missing items, so an approved shop never
  gets a "missing" list
- Time off: a start more than 365 days ahead → 400 with message "Time off must start within a year"
- `updateServiceSchema` and `updateStaffSchema` are written without defaults, so a partial update never resets
  `isActive`. The create schemas keep `isActive` default `true`
- Wizard step 3 "done" is remembered in `sessionStorage` (default hours already exist, so the server cannot tell).
  If storage is blocked, the barber just sees the hours step again
- "Copy Monday to all weekdays" copies to Tuesday–Friday (Saturday is a normal working day in Pakistan, so it is
  left alone)
- Wizard step 5 cannot know in advance that uploads are unavailable; the uploader says "Image uploads are not set up
  yet" after the first attempt and Continue stays available
- The staff photo is saved at once when editing an existing barber; for a new barber it is saved with the create call
- `/barber` keeps a placeholder (now inside the sidebar layout) until 6.5

**UI / tooling**
- shadcn sidebar tokens set to the CLAUDE.md §5 palette: charcoal panel, active item in brass `#ca8a04`, which keeps
  4.5:1 on charcoal (`#a16207` does not)
- The sidebar becomes a sheet below 1024 px (spec): `useIsMobile` breakpoint 1024 and the sidebar's `md:` classes
  changed to `lg:`. `useIsMobile` rewritten with `useSyncExternalStore`, and the menu skeleton width made fixed,
  both for React Compiler lint rules
- Tests mock `next/image` globally (it validates hosts against `next.config`, which tests do not load) and shim
  `matchMedia`
- `.vscode` added to `.prettierignore` (the untracked local settings file failed `npm run lint`)
- `initials()` reused from `user-menu.tsx` instead of a second copy

**Not checked (need a human or real services)**
- Live Cloudinary upload and delete (3.1, 3.7): no keys yet. Fake image store tests cover the API
- Live Nominatim search and dragging the pin (3.3); live end-to-end wizard and every editor page at 360/768/1024/
  1440 px (3.8, 3.9, M1)
- `next build` passes with `NODE_ENV=production`. It fails locally without it, because `next.config.mjs` loads the root
  `.env`, which sets `NODE_ENV=development` (pre-existing, not Phase 3)
