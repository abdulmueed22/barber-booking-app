# Graph Report - barber-booking-app  (2026-11-23)

## Corpus Check
- Large corpus: 527 files · ~266,866 words. Semantic extraction will be expensive (many Claude tokens). Consider running on a subfolder.

## Summary
- 3174 nodes · 10641 edges · 117 communities (115 shown, 2 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 185 edges (avg confidence: 0.86)
- Token cost: 546,544 input · 0 output

## Community Hubs (Navigation)
- API Image Store and DB Types
- API Table Usage and Tests
- Database Schema Tables
- Express App Composition
- Web Dependencies and UI Kit
- Slot Engine
- Auth Forms
- Password and Token Crypto
- Booking Specs Phases 5-6
- Shop Settings Forms
- Seed Data Generators
- Booking Service Rules
- Barber Bookings API and Schemas
- Barber Dialogs and Photo Manager
- Barber Dashboard Shell
- Favourites Repository
- Shop and Browsing Specs Phases 3-4
- Availability Schemas and Routes
- Services Manager UI
- Auth Controller and Cookies
- Barber Calendar Page
- DB Client and Migrations
- Barber Dashboard Home
- Barber Settings Pages
- Customer Booking Flow
- Root Tooling Config
- Auth Pages
- Onboarding Wizard
- CI Workflow
- Shared Enums and Schema Tests
- Shops Repository and PG Errors
- Row Actions and User Menu
- API Dev Dependencies
- App Errors and Booking Rules
- Auth Middleware
- TypeScript Configs
- Barber Action Tests
- Web Route Guards
- Availability Repository
- Services Repository
- Architecture Doc
- Open Status Time Logic
- Admin and Auth Layouts
- Shop Detail Page
- Web Dev Dependencies
- Date Strip and Slot Grid
- Barber Bookings List Page
- Barber Sidebar Tests
- Booking Sheet and Walk-In
- API Runtime Dependencies
- Location Picker Map
- Booking Cards and Actions
- Barber Shell Tests
- Customer Booking Tests
- Favourites and Shops Loading
- Password Form Tests
- Login Form Tests
- Env Loading and Next Config
- Barber Bookings Repository
- shadcn Components Config
- Auth Spec and Review
- Slots API
- Home Page and Categories
- Filter Panel
- Web API Client
- Barber Booking Cache Keys
- Docker Compose
- Project Rules and Spec Workflow
- Cancel and Reschedule Tests
- Shop Search Results Page
- Memory and Tech Stack
- Database Spec and Review
- Public Search Schemas
- Nominatim Geocoder
- Build Plan
- Shared Package Config
- Error Handler Middleware
- Hours Table and Open Badge
- Seed Guard and Drizzle Config
- Search Bar and Filters State
- Search Navigation and Sort
- Shop Card and Ratings
- Setup Spec and Review
- Shop and Booking Reviews
- Phase Reviewer Agent
- Root Layout and Fonts
- Pagination
- Reviews Section
- DB Constraint Tests
- Auth Integration Tests
- Hours Editor
- Calendar Export and Directions
- My Bookings Page
- Phase Build Skill
- API Scripts
- Booking Flow Tests
- Active Filter Chips
- Booking API Tests
- Onboarding Wizard Tests
- Barber Bookings Review
- Favourites API Tests
- Slots API Tests
- Health Check
- Book Page
- Next.js Skeleton and API Client
- Upload Schemas
- Favourites Grid Tests
- Password Reset Tests
- Register Form Tests
- Booking Sheet Tests
- Image Uploader Tests
- Prettier Config
- Web Scripts
- Web Test Setup
- Browsing Review
- Session Change Tests
- Misc 116

## God Nodes (most connected - your core abstractions)
1. `Button()` - 136 edges
2. `react` - 108 edges
3. `lucide-react` - 105 edges
4. `next` - 77 edges
5. `AppError` - 68 edges
6. `db` - 63 edges
7. `Skeleton()` - 60 edges
8. `drizzle-orm` - 56 edges
9. `ApiError` - 49 edges
10. `testApp()` - 48 edges

## Surprising Connections (you probably didn't know these)
- `Non-negotiables` --semantically_similar_to--> `Banned dependencies (Prisma, Redis, MongoDB, Firebase, NextAuth...)`  [INFERRED] [semantically similar]
  CLAUDE.md → docs/ARCHITECTURE.md
- `Milestones M1-M5` --semantically_similar_to--> `Milestones M1-M5`  [INFERRED] [semantically similar]
  CLAUDE.md → docs/BUILDPLAN.md
- `Phase review checklist` --references--> `Error shape and AppError / errorHandler`  [INFERRED]
  .claude/agents/phase-reviewer.md → docs/ARCHITECTURE.md
- `Cross-phase dependency deferral (e.g. 2.6 -> 8.1)` --conceptually_related_to--> `Three-step phase pipeline (spec -> build -> review)`  [INFERRED]
  docs/BUILDPLAN.md → CLAUDE.md
- `Non-negotiables` --references--> `Same-origin /api rewrite trick`  [INFERRED]
  CLAUDE.md → docs/ARCHITECTURE.md

## Import Cycles
- 2-file cycle: `apps/api/src/db/schema/catalog.ts -> apps/api/src/db/schema/shops.ts -> apps/api/src/db/schema/catalog.ts`

## Hyperedges (group relationships)
- **Phase pipeline commands, skills and reviewer agent** — _claude_commands_spec_phase_doc, _claude_skills_phase_spec_skill_doc, _claude_commands_build_phase_doc, _claude_skills_phase_build_skill_doc, _claude_commands_review_phase_doc, _claude_skills_phase_review_skill_doc, _claude_agents_phase_reviewer_doc [EXTRACTED 1.00]
- **Pipeline gates along the spec status lifecycle** — _claude_skills_phase_spec_skill_previous_reviewed_gate, _claude_skills_phase_build_skill_approved_spec_gate, _claude_skills_phase_review_skill_implemented_gate, _claude_skills_phase_spec_template_status_lifecycle [INFERRED 0.85]
- **Double-booking prevention** — docs_architecture_no_staff_overlap, docs_architecture_booking_transaction, docs_architecture_slot_engine, docs_buildplan_concurrency_test [INFERRED 0.85]
- **Auth session lifecycle (rotation, reuse interval, proxy and client refresh)** — docs_specs_phase_02_auth_rotating_refresh_tokens, docs_specs_phase_02_auth_reuse_interval_30s, docs_specs_phase_02_auth_hash_token, docs_specs_phase_02_auth_proxy_ts, docs_specs_phase_02_auth_api_fetch_refresh_once, docs_reviews_phase_02_review_reuse_interval_successor_check [EXTRACTED 1.00]
- **Double-booking defense layers** — docs_specs_phase_01_database_no_staff_overlap, docs_specs_phase_00_setup_error_handler_mapping, docs_reviews_phase_05_review_layered_race_handling, docs_reviews_phase_05_review_reschedule_customer_lock, docs_reviews_phase_06_review_walk_in_savepoint_fallback [INFERRED 0.85]
- **Secret-safe error logging chain** — docs_reviews_phase_01_review_drizzle_params_log_leak, docs_specs_phase_01_database_map_error_cause_chain, docs_specs_phase_02_auth_serialize_error, docs_specs_phase_00_setup_error_handler_mapping [INFERRED 0.85]
- **Cloudinary signed-upload image pipeline** — docs_specs_phase_03_barber_shop_imagestore, docs_specs_phase_03_barber_shop_verifyimage, docs_specs_phase_03_barber_shop_imageuploader, docs_specs_phase_03_barber_shop_task_3_7_photos, docs_specs_phase_03_barber_shop_task_3_6_staff_crud [EXTRACTED 1.00]
- **Shared public shop rules used by search, profile and favourites** — docs_specs_phase_04_public_browsing_public_visibility_rule, docs_specs_phase_04_public_browsing_bookable_service, docs_specs_phase_04_public_browsing_open_now, docs_specs_phase_04_public_browsing_haversine_distance [EXTRACTED 1.00]
- **Double-booking prevention (exclusion constraint, savepoint retry, re-check)** — docs_specs_phase_05_booking_slot_taken_23p01, docs_specs_phase_05_booking_savepoint_staff_retry, docs_specs_phase_05_booking_post_bookings, docs_specs_phase_06_barber_bookings_walk_in, docs_specs_phase_05_booking_concurrency_test [EXTRACTED 1.00]
- **Guarded conditional UPDATE to prevent lost updates** — docs_specs_phase_05_booking_cancel_reschedule, docs_specs_phase_06_barber_bookings_setstatus, docs_specs_phase_07_reviews_barber_reply [INFERRED 0.85]
- **No-op after-commit event hooks filled in Phase 8** — docs_specs_phase_05_booking_bookingevents, docs_specs_phase_07_reviews_reviewevents, docs_specs_phase_05_booking_post_bookings, docs_specs_phase_06_barber_bookings_barber_bookings_api [INFERRED 0.85]

## Communities (117 total, 2 thin omitted)

### Community 0 - "API Image Store and DB Types"
Cohesion: 0.06
Nodes (68): Db, DbOrTx, ALLOWED_FORMATS, CloudinaryConfig, createCloudinaryStore(), uploadsUnavailable(), BrandImage, brandPublicId() (+60 more)

### Community 1 - "API Table Usage and Tests"
Cohesion: 0.07
Nodes (40): bookings, staff, shopHours, shopPhotos, StoredImage, addTimeOff(), barberWithShop(), putHours() (+32 more)

### Community 2 - "Database Schema Tables"
Cohesion: 0.07
Nodes (54): adminLogs, categories, chatMessages, ChunkMetadata, documentChunks, EMBEDDING_DIMENSIONS, kbDocuments, id() (+46 more)

### Community 3 - "Express App Composition"
Cohesion: 0.05
Nodes (49): AppDeps, createApp(), defaultDeps, envImageStore(), app(), CLOUDINARY_KEYS, DEFAULT_NOMINATIM_USER_AGENT, Env (+41 more)

### Community 4 - "Web Dependencies and UI Kit"
Cohesion: 0.06
Nodes (51): dependencies, @barber/shared@*, class-variance-authority@^0.7.1, cn@^0.5.2, date-fns@^4.4.0, date-fns-tz@^3.2.0, @hookform/resolvers@^7.0.7, leaflet@^1.9.4 (+43 more)

### Community 5 - "Slot Engine"
Cohesion: 0.08
Nodes (54): checkWalkIn(), dateWindowReason(), dayRange(), EngineInput, EngineResult, EngineSlot, generateSlots(), localDateOf() (+46 more)

### Community 6 - "Auth Forms"
Cohesion: 0.12
Nodes (46): ForgotPasswordForm(), FormAlert(), LoginForm(), PasswordInput(), PasswordInputProps, FIELDS, RegisterForm(), resetFormSchema (+38 more)

### Community 7 - "Password and Token Crypto"
Cohesion: 0.07
Nodes (53): cookie-parser@^1.4.7, getDummyHash(), hashPassword(), verifyPassword(), ACCESS_TOKEN_AUDIENCE, ACCESS_TOKEN_ISSUER, AccessClaims, generateOpaqueToken() (+45 more)

### Community 8 - "Booking Specs Phases 5-6"
Cohesion: 0.05
Nodes (59): Phase 05 Slots and Booking Spec, Book again link, Booking constants (SLOT_STEP_MIN, CUSTOMER_CHANGE_CUTOFF_MIN, MAX_UPCOMING_BOOKINGS), Booking flow /book/[shopSlug], BookingDetail / BookingSummary types, BookingEvents hook, bookingStatusTone / BookingStatusBadge, Customer cancel and reschedule (2 h cutoff) (+51 more)

### Community 9 - "Shop Settings Forms"
Cohesion: 0.10
Nodes (42): BookingRulesForm(), NOTICE_OPTIONS, defaultsOf(), DURATIONS, FIELDS, Props, ServiceDialog(), serviceFormSchema (+34 more)

### Community 10 - "Seed Data Generators"
Cohesion: 0.06
Nodes (50): buildSeedBookings(), BuildSeedBookingsInput, Busy, finalStatus(), mulberry32(), pick(), planFor(), PlanItem (+42 more)

### Community 11 - "Booking Service Rules"
Cohesion: 0.09
Nodes (51): notFound(), isExclusionViolation(), canTransition(), isOnSlotGrid(), getSlots(), loadBookableShop(), shopNotFound(), slotsResponse() (+43 more)

### Community 12 - "Barber Bookings API and Schemas"
Cohesion: 0.06
Nodes (43): createBarberBookingController(), idOf(), barberBookingRoutes(), Options, BarberBookingService, createBookingController(), idOf(), BookingEvents (+35 more)

### Community 13 - "Barber Dialogs and Photo Manager"
Cohesion: 0.13
Nodes (41): BarberCancelDialog(), NoShowDialog(), BrandImage(), BrandImages(), GalleryManager(), shift(), move(), PhotoManager() (+33 more)

### Community 14 - "Barber Dashboard Shell"
Cohesion: 0.08
Nodes (39): BarberDashboardLayout(), metadata, BarberShell(), MobileTopBar(), ShellSkeleton(), ShopContext, useShop(), BARBER_NAV (+31 more)

### Community 15 - "Favourites Repository"
Cohesion: 0.10
Nodes (45): countFavourites(), countPublicFavourites(), deleteFavourite(), hasFavourite(), insertFavourite(), listPublicFavouriteIds(), lockCustomer(), publicFavourites() (+37 more)

### Community 16 - "Shop and Browsing Specs Phases 3-4"
Cohesion: 0.06
Nodes (39): Phase 03 Spec: Barber onboarding and shop management, POST /auth/change-password, Phase 3 error codes (NOT_OWNER, NO_SHOP, SHOP_INCOMPLETE, PHOTO_LIMIT, ...), ImageStore interface (Cloudinary wrapper, injectable), <ImageUploader> component, <LocationPicker> (Leaflet draggable pin + coordinate inputs), MyShop response type, <ShopStatusBanner> (pending/rejected/suspended) (+31 more)

### Community 17 - "Availability Schemas and Routes"
Cohesion: 0.07
Nodes (36): createAvailabilityController(), availabilityRoutes(), createTimeOffSchema, putShopHoursSchema, ShopHoursDayInput, shopHoursDaySchema, TIME_OFF_MAX_DAYS, timeOffQuerySchema (+28 more)

### Community 18 - "Services Manager UI"
Cohesion: 0.08
Nodes (42): onSubmit(), confirm(), DialogState, move(), ServicesManager(), shift(), toggleVisible(), Resubmit() (+34 more)

### Community 19 - "Auth Controller and Cookies"
Cohesion: 0.07
Nodes (37): ACCESS_TOKEN_TTL_SEC, REFRESH_TOKEN_TTL_MS, createAuthController(), refreshCookie(), ACCESS_COOKIE, baseOptions(), clearAuthCookies(), REFRESH_COOKIE (+29 more)

### Community 20 - "Barber Calendar Page"
Cohesion: 0.10
Nodes (38): CalendarLoading(), metadata, Page(), WalkInDefaults, BookingCalendar(), buildColumns(), calendarQueryString(), parseCalendarParams() (+30 more)

### Community 21 - "DB Client and Migrations"
Cohesion: 0.10
Nodes (23): db, DbTx, pool, migrationsFolder, NOW, app(), barberRoutes(), NOW (+15 more)

### Community 22 - "Barber Dashboard Home"
Cohesion: 0.15
Nodes (34): metadata, Page(), actionErrorMessage(), BookingActionButtons(), useRunAction(), BookingListCard(), BookingsTable(), AgendaItem() (+26 more)

### Community 23 - "Barber Settings Pages"
Cohesion: 0.08
Nodes (34): metadata, Page(), metadata, Page(), metadata, Page(), metadata, Page() (+26 more)

### Community 24 - "Customer Booking Flow"
Cohesion: 0.10
Nodes (35): Flow(), STEP_HEADINGS, BookingStepper(), Props, BookingSummary(), Props, CONFIRM_FORM_ID, RescheduleBody() (+27 more)

### Community 25 - "Root Tooling Config"
Cohesion: 0.07
Nodes (39): devDependencies, concurrently@^10.0.7, eslint@^9.39.5, eslint-config-prettier@^10.1.8, @eslint/js@^9.39.5, eslint-plugin-react-hooks@^7.1.1, globals@^17.14.0, jsdom@^26.1.0 (+31 more)

### Community 26 - "Auth Pages"
Cohesion: 0.13
Nodes (20): ForgotPasswordPage(), metadata, LoginPage(), metadata, metadata, RegisterPage(), metadata, ResetPasswordPage() (+12 more)

### Community 27 - "Onboarding Wizard"
Cohesion: 0.11
Nodes (26): ActionBar(), ContinueButton(), OnboardingWizard(), goTo(), onSubmitShop(), renderStep(), parseStep(), STEP_TEXT (+18 more)

### Community 28 - "CI Workflow"
Cohesion: 0.05
Nodes (38): env, runs-on, services, steps, timeout-minutes, concurrency, cancel-in-progress, group (+30 more)

### Community 29 - "Shared Enums and Schema Tests"
Cohesion: 0.11
Nodes (29): EXPECTED_ENUMS, EXPECTED_TABLES, bookingActor, bookingStatus, chatRole, chunkSourceType, kbDocumentStatus, shopStatus (+21 more)

### Community 30 - "Shops Repository and PG Errors"
Cohesion: 0.11
Nodes (31): isUniqueViolation(), pgError(), countActive(), DEFAULT_HOURS, findShopRowByOwner(), hasBookableService(), hasOpenDay(), insertDefaultHours() (+23 more)

### Community 31 - "Row Actions and User Menu"
Cohesion: 0.11
Nodes (19): BookingRowActions(), Props, StaffStep(), AccountMenu(), MenuLink, ROLE_LINKS, StaffList(), Avatar() (+11 more)

### Community 32 - "API Dev Dependencies"
Cohesion: 0.08
Nodes (34): devDependencies, drizzle-kit@^0.31.11, pino-pretty@^13.2.0, supertest@^7.3.2, tsup@^8.5.1, tsx@^4.23.15, @types/bcrypt@^6.0.0, @types/cookie-parser@^1.4.10 (+26 more)

### Community 33 - "App Errors and Booking Rules"
Cohesion: 0.10
Nodes (28): AppError, ACTION_TARGET, actionError(), ActionSubject, assertBarberAction(), barberActions(), bookingNotStarted(), bookingStarted() (+20 more)

### Community 34 - "Auth Middleware"
Cohesion: 0.17
Nodes (24): authenticate(), authorize(), readAccessCookie(), noStore(), createRateLimiter(), Options, Schemas, testApp() (+16 more)

### Community 35 - "TypeScript Configs"
Cohesion: 0.06
Nodes (31): compilerOptions, types, extends, include, compilerOptions, allowJs, incremental, jsx (+23 more)

### Community 36 - "Barber Action Tests"
Cohesion: 0.09
Nodes (20): bookingServices, staffServices, timeOff, act(), Action, app(), booking(), NOW (+12 more)

### Community 37 - "Web Route Guards"
Cohesion: 0.12
Nodes (24): jose@^6.2.17, GUEST_ONLY_PATHS, homeFor(), isGuestOnly(), matchesPrefix(), postAuthTarget(), PROTECTED_PREFIXES, requiredRoleFor() (+16 more)

### Community 38 - "Availability Repository"
Cohesion: 0.11
Nodes (27): countOverlappingBookings(), deleteTimeOff(), findTimeOffItem(), insertTimeOff(), listOverlappingTimeOff(), listTimeOff(), staffRows(), timeOffColumns (+19 more)

### Community 39 - "Services Repository"
Cohesion: 0.13
Nodes (28): activeStaffIds(), deleteService(), hasBookings(), insertService(), isActiveCategory(), linkStaff(), listServiceItems(), nextSortOrder() (+20 more)

### Community 40 - "Architecture Doc"
Cohesion: 0.11
Nodes (26): apps/web AGENTS.md (Next.js agent rules), Barber actions (guarded UPDATE, BOOKING_NOT_STARTED), BookingEvents hook (after commit), Create booking transaction (23P01 -> 409 SLOT_TAKEN), Cloudinary signed uploads, Database conventions (uuid, UTC timestamptz, numeric money, soft delete), Free deployment (Vercel, Render, Neon), EmailService (console/resend/smtp) (+18 more)

### Community 41 - "Open Status Time Logic"
Cohesion: 0.13
Nodes (26): ALL_CLOSED, base, OPEN_STATUS_CASES, OpenStatusCase, STANDARD_HOURS, covering(), formatterFor(), formatters (+18 more)

### Community 42 - "Admin and Auth Layouts"
Cohesion: 0.13
Nodes (20): AdminHomePage(), metadata, AuthLayout(), Loading(), BookingDetailPage(), DetailForId(), metadata, Params (+12 more)

### Community 43 - "Shop Detail Page"
Cohesion: 0.12
Nodes (22): Loading(), generateMetadata(), minPriceOf(), PageProps, Params, reviewsPageFrom(), Section(), SECTIONS (+14 more)

### Community 44 - "Web Dev Dependencies"
Cohesion: 0.07
Nodes (29): devDependencies, shadcn@^4.23.0, tailwindcss@4.3.3, @tailwindcss/turbopack@4.3.3, @testing-library/dom@^10.4.2, @testing-library/jest-dom@^7.0.1, @testing-library/react@^16.3.3, @testing-library/user-event@^14.6.12 (+21 more)

### Community 45 - "Date Strip and Slot Grid"
Cohesion: 0.14
Nodes (24): DateStrip(), Props, emptyDayMessage(), Props, SlotGrid(), noop(), Props, SlotPicker() (+16 more)

### Community 46 - "Barber Bookings List Page"
Cohesion: 0.18
Nodes (21): BookingsLoading(), metadata, Page(), BarberBookings(), BookingsFilters(), ToggleGroup(), BookingFilters, DEFAULT_FILTERS (+13 more)

### Community 47 - "Barber Sidebar Tests"
Cohesion: 0.09
Nodes (19): nav, router, get, nav, router, ROWS, BOOKINGS, get (+11 more)

### Community 48 - "Booking Sheet and Walk-In"
Cohesion: 0.21
Nodes (22): BookingDetails(), BookingSheet(), Harness(), WalkInDialog(), RescheduleDialog(), FilterOptions, FilterSheet(), FieldSeparator() (+14 more)

### Community 49 - "API Runtime Dependencies"
Cohesion: 0.08
Nodes (26): dependencies, @barber/shared@*, bcrypt@^6.0.0, cloudinary@^2.11.0, cors@^2.8.6, date-fns@^4.4.0, date-fns-tz@^3.2.0, drizzle-orm@^0.45.4 (+18 more)

### Community 50 - "Location Picker Map"
Cohesion: 0.13
Nodes (21): react-dom@19.3.0, ClickToMove(), DEFAULT_CENTER, FollowPin(), LatLng, LocationPickerMap(), hasPoint(), FitBounds() (+13 more)

### Community 51 - "Booking Cards and Actions"
Cohesion: 0.23
Nodes (20): ShopsError(), BookAgainLink(), AddToCalendarButton(), DirectionsLink(), BookingCard(), Props, BookingChangeActions(), ACTOR_LABELS (+12 more)

### Community 52 - "Barber Shell Tests"
Cohesion: 0.10
Nodes (16): get, renderShell(), router, get, post, renderDialog(), SERVICES, STAFF (+8 more)

### Community 53 - "Customer Booking Tests"
Cohesion: 0.13
Nodes (11): get, post, toast, get, patch, shop, toast, { hours } (+3 more)

### Community 54 - "Favourites and Shops Loading"
Cohesion: 0.16
Nodes (18): FavouritesPage(), metadata, Loading(), ShopsLoading(), FavouritesGrid(), pageFrom(), FavouriteButton(), favouriteNavigation (+10 more)

### Community 55 - "Password Form Tests"
Cohesion: 0.11
Nodes (15): post, router, post, photo(), put, shopWith(), del, patch (+7 more)

### Community 56 - "Login Form Tests"
Cohesion: 0.10
Nodes (15): customer, post, router, search, get, post, router, toast (+7 more)

### Community 57 - "Env Loading and Next Config"
Cohesion: 0.12
Nodes (11): dotenv@^18.0.10, repoRoot, nextConfig, repoRoot, @next/env@^16.4.6, child, here, nextBin (+3 more)

### Community 58 - "Barber Bookings Repository"
Cohesion: 0.16
Nodes (19): BarberRow, calendarStaff(), columns, dashboardCounts(), dayBookings(), escapeLike(), findBarberBooking(), ListFilters (+11 more)

### Community 59 - "shadcn Components Config"
Cohesion: 0.10
Nodes (19): aliases, components, hooks, lib, ui, utils, iconLibrary, registries (+11 more)

### Community 60 - "Auth Spec and Review"
Cohesion: 0.18
Nodes (18): Drizzle query params leak into 500 logs (Medium), Phase 02 Authentication and RBAC Review, Forgot-password timing reveals registered email (Low), Stale-token logout race triggers global revoke (Low), Reuse interval requires active successor (Medium fix), updated_at dispute ($onUpdate), authenticate / optionalAuth / authorize middleware, Phase 02 Authentication and RBAC Specification (+10 more)

### Community 61 - "Slots API"
Cohesion: 0.17
Nodes (15): createSlotsController(), slotRoutes(), SLOTS_RATE_LIMIT, createSlotsService(), SlotsService, cachePublic(), createPublicShopController(), paramsOr404() (+7 more)

### Community 62 - "Home Page and Categories"
Cohesion: 0.20
Nodes (13): HomePage(), metadata, CategoryChips(), CategoryLinks(), ICONS, HeroSearch(), HeroSearchForm(), HowItWorks() (+5 more)

### Community 63 - "Filter Panel"
Cohesion: 0.16
Nodes (14): FilterPanel(), options, renderWith(), router, MESSAGES, NearMeControl(), noop(), roundCoordinate() (+6 more)

### Community 64 - "Web API Client"
Cohesion: 0.17
Nodes (15): ApiErrorCode, apiFetch(), isBrowser(), navigation, NO_REFRESH_PATHS, onAuthFailure(), readJson(), refreshSession() (+7 more)

### Community 65 - "Barber Booking Cache Keys"
Cohesion: 0.12
Nodes (17): ACTION_PATH, ACTION_STATUS, ActionVars, barberBookingKeys, BOOKING_CACHES, LIVE, Patch, patchBookingEverywhere() (+9 more)

### Community 66 - "Docker Compose"
Cohesion: 0.11
Nodes (18): container_name, environment, healthcheck, image, ports, restart, volumes, POSTGRES_DB (+10 more)

### Community 67 - "Project Rules and Spec Workflow"
Cohesion: 0.14
Nodes (12): /spec-phase command, phase-spec skill, Booking-status semantic colors, Design system (charcoal + brass gold, Soft UI Evolution), CLAUDE.md project instructions, Milestones M1-M5, SRS (Barber Booking Web App.docx), Typography: Playfair Display + Inter (+4 more)

### Community 68 - "Cancel and Reschedule Tests"
Cohesion: 0.15
Nodes (15): app(), bookAt(), cancel(), Deps, iso(), move(), newCustomer(), NOW (+7 more)

### Community 69 - "Shop Search Results Page"
Cohesion: 0.25
Nodes (15): generateMetadata(), PageProps, Results(), ResultsBody(), ResultsHeader(), ShopsPage(), NoResults(), PageNotFound() (+7 more)

### Community 70 - "Memory and Tech Stack"
Cohesion: 0.15
Nodes (12): Environment variables (.env.example, config/env.ts), Frontend conventions (Server Components, Cache Components), Tech stack (Next.js, Express, PostgreSQL, Drizzle, LangChain.js), Current status (Phase 6 reviewed, M2 reached), Decisions log, External accounts and keys (free tiers), Known issues / blockers / TODO, Phase 7 reviews spec (Draft) (+4 more)

### Community 71 - "Database Spec and Review"
Cohesion: 0.18
Nodes (13): Phase 01 Database Review, Seeded barber replies timestamped after now (Low), Neon cold-connection test flakiness, Phase 01 Database Specification, document_chunks vector(768) with HNSW index, mapError DrizzleQueryError cause-chain fix, refresh_tokens table (rotation chain), review_reports table (+5 more)

### Community 72 - "Public Search Schemas"
Cohesion: 0.13
Nodes (15): favouriteParamsSchema, FAVOURITES_MAX, MIN_RATINGS, RADIUS_KM, searchRuleIssues(), SearchShape, SHOP_MAP_LIMIT, SHOP_SEARCH_DEFAULT_LIMIT (+7 more)

### Community 73 - "Nominatim Geocoder"
Cohesion: 0.19
Nodes (11): envGeocoder(), createNominatimGeocoder(), callUpstream(), Geocoder, GeocodeUnavailableError, NominatimItem, NominatimOptions, okBody (+3 more)

### Community 74 - "Build Plan"
Cohesion: 0.23
Nodes (15): Pages by priority, Phase 0 - Project setup, Phase 1 - Database, Phase 10 - RAG chatbot (M4), Phase 11 - Polish, Phase 12 - Deployment (M5), Phase 2 - Authentication and RBAC, Phase 3 - Barber onboarding and shop management (M1) (+7 more)

### Community 75 - "Shared Package Config"
Cohesion: 0.14
Nodes (15): dependencies, zod@^4.6.7, devDependencies, vitest@^4.1.12, exports, ./open-status-cases, vitest, zod (+7 more)

### Community 76 - "Error Handler Middleware"
Cohesion: 0.27
Nodes (11): testApp(), errorHandler(), field(), findPgError(), mapError(), Mapped, serializeError(), drizzleQueryError() (+3 more)

### Community 77 - "Hours Table and Open Badge"
Cohesion: 0.26
Nodes (10): formatClosure(), HoursTable(), { hours }, OpenStatus(), minuteNow(), subscribe(), useMinute(), formatTimeOfDay() (+2 more)

### Community 78 - "Seed Guard and Drizzle Config"
Cohesion: 0.32
Nodes (8): loadDotenvFile(), describe(), assertSeedAllowed(), DEFAULT_DEMO_PASSWORD, SEED_REFUSED_MESSAGE, seedPassword(), SeedRefusedError, main()

### Community 79 - "Search Bar and Filters State"
Cohesion: 0.25
Nodes (11): SearchBar(), activeFilterCount(), FilterKey, hasAnyFilter(), KEYS, paramsToSearchQuery(), RawParams, read() (+3 more)

### Community 80 - "Search Navigation and Sort"
Cohesion: 0.24
Nodes (10): PendingRegion(), SearchNavigation, SearchNavigationContext, useSearchNavigation(), LABELS, SortSelect(), renderWith(), router (+2 more)

### Community 81 - "Shop Card and Ratings"
Cohesion: 0.34
Nodes (9): OpenBadge(), RatingStars(), ShopCard(), ShopHero(), formatDistance(), formatPlace(), formatRating(), paisaFormat (+1 more)

### Community 82 - "Setup Spec and Review"
Cohesion: 0.23
Nodes (10): CI green on push criterion, Phase 00 Project Setup Review, npm ci jsdom override conflict (High), Phase 00 Project Setup Specification, HealthResponse shape for 200 and 503, Task 0.1 Monorepo with npm workspaces, Task 0.2 TypeScript strict, ESLint, Prettier, env files, Task 0.3 Docker Compose Postgres with pgvector (+2 more)

### Community 83 - "Shop and Booking Reviews"
Cohesion: 0.15
Nodes (10): Phase 03 Barber Onboarding and Shop Management Review, Nominatim 403 for Node.js requests (environment), Per-route 401/403 test coverage gap (Medium), Touch targets under 44 px (Medium), Forms not on React Hook Form, unrecorded deviation (Medium), Phase 05 Slots and Booking Review, isUpcoming() for past active bookings (Medium, fixed), Reschedule missing customer lock (Medium, fixed) (+2 more)

### Community 84 - "Phase Reviewer Agent"
Cohesion: 0.23
Nodes (6): phase-reviewer agent, /review-phase command, Disputed findings section, phase-review skill, Single re-review after fixes, Definition of done (every task)

### Community 85 - "Root Layout and Fonts"
Cohesion: 0.23
Nodes (9): next-themes@^0.4.6, inter, metadata, playfair, RootLayout(), makeQueryClient(), Providers(), Toaster() (+1 more)

### Community 86 - "Pagination"
Cohesion: 0.38
Nodes (11): pageWindow(), ResultsPagination(), buttonVariants, Pagination(), PaginationContent(), PaginationEllipsis(), PaginationItem(), PaginationLink() (+3 more)

### Community 87 - "Reviews Section"
Cohesion: 0.28
Nodes (8): ReviewsList(), ReviewsSection(), getShop(), getShopReviews(), getTopRatedShops(), orNull(), Paginated, PublicReview

### Community 88 - "DB Constraint Tests"
Cohesion: 0.18
Nodes (10): at(), booking(), Fixture, SLOT_TAKEN, services, reviews, expectPgError(), pgErrorOf() (+2 more)

### Community 89 - "Auth Integration Tests"
Cohesion: 0.27
Nodes (10): app(), CookieJar, cookiesOf(), meWith(), newEmail(), refreshWith(), registerBody(), registerUser() (+2 more)

### Community 90 - "Hours Editor"
Cohesion: 0.23
Nodes (10): COPY_TARGETS, DEFAULT_OPEN, HoursEditor(), change(), onSubmit(), toggle(), Props, RowErrors (+2 more)

### Community 91 - "Calendar Export and Directions"
Cohesion: 0.33
Nodes (9): buildIcs(), directionsUrl(), encoder, escapeIcsText(), foldIcsLine(), icsFileName(), icsTime(), NOW (+1 more)

### Community 92 - "My Bookings Page"
Cohesion: 0.35
Nodes (8): Loading(), metadata, MyBookingsPage(), MyBookings(), MyBookingsSkeleton(), pageFrom(), TABS, useMyBookings()

### Community 93 - "Phase Build Skill"
Cohesion: 0.24
Nodes (7): /build-phase command, Base commit recorded in spec header, phase-build skill, API contract table, Phase spec template, Spec Implementation notes section, Spec status lifecycle (Draft -> Approved -> Implemented -> Reviewed)

### Community 94 - "API Scripts"
Cohesion: 0.20
Nodes (10): scripts, build, db:generate, db:migrate, db:seed, db:studio, dev, start (+2 more)

### Community 95 - "Booking Flow Tests"
Cohesion: 0.24
Nodes (8): continueButton(), get, heading(), nav, post, shop, toast, toConfirmStep()

### Community 96 - "Active Filter Chips"
Cohesion: 0.27
Nodes (8): ActiveFilters(), Chip, filterChips(), categories, renderWith(), router, SearchPatch, SearchState

### Community 97 - "Booking API Tests"
Cohesion: 0.28
Nodes (7): app(), at(), body(), book(), newCustomer(), NOW, barber()

### Community 98 - "Onboarding Wizard Tests"
Cohesion: 0.22
Nodes (6): get, patch, post, router, search, serve()

### Community 99 - "Barber Bookings Review"
Cohesion: 0.31
Nodes (6): Calendar and walk-in load the shop twice (Low), Phase 06 Barber Booking Management Review, Optimistic rollback restores only failed booking (Low, fixed), errorHandler error mapping (23P01 to SLOT_TAKEN), no_staff_overlap exclusion constraint, Task 1.3 Constraints, checks and special indexes

### Community 100 - "Favourites API Tests"
Cohesion: 0.43
Nodes (7): favourites, add(), api(), ids(), idsOf(), list(), remove()

### Community 101 - "Slots API Tests"
Cohesion: 0.36
Nodes (6): addBooking(), app(), getSlots(), iso(), NOW, pk()

### Community 102 - "Health Check"
Cohesion: 0.46
Nodes (5): createHealthController(), healthRoutes(), createHealthService(), HealthService, HealthResponse

### Community 103 - "Book Page"
Cohesion: 0.39
Nodes (7): BookPage(), FlowForSlug(), metadata, Params, BookingFlow(), BookingFlowSkeleton(), StateCard()

### Community 104 - "Next.js Skeleton and API Client"
Cohesion: 0.29
Nodes (7): LayoutProps typecheck failure on clean checkout (High), Off-token bg-white Resubmit button breaks dark mode (Medium), apiFetch wrapper and ApiError, Task 0.5 Next.js skeleton, /api rewrite, home health check, apiFetch refresh-once on 401, proxy.ts route protection with in-proxy refresh, Task 2.4 Route protection, /403, auto refresh

### Community 105 - "Upload Schemas"
Cohesion: 0.25
Nodes (7): GALLERY_MAX, IMAGE_MIME_TYPES, savedImageSchema, UPLOAD_PURPOSES, UploadPurpose, UploadSignatureBody, uploadSignatureSchema

### Community 106 - "Favourites Grid Tests"
Cohesion: 0.29
Nodes (6): customer, del, get, post, saved, toast

### Community 107 - "Password Reset Tests"
Cohesion: 0.29
Nodes (5): post, router, search, toast, TOKEN

### Community 108 - "Register Form Tests"
Cohesion: 0.29
Nodes (3): post, router, search

### Community 109 - "Booking Sheet Tests"
Cohesion: 0.33
Nodes (6): CAL_KEY, get, post, renderSheet(), toast, makeBarberCalendar()

### Community 110 - "Image Uploader Tests"
Cohesion: 0.29
Nodes (4): post, signature, upload, UploadAbortedError

### Community 111 - "Prettier Config"
Cohesion: 0.29
Nodes (6): plugins, printWidth, semi, singleQuote, tailwindStylesheet, trailingComma

### Community 112 - "Web Scripts"
Cohesion: 0.33
Nodes (6): scripts, build, dev, start, test, typecheck

### Community 114 - "Browsing Review"
Cohesion: 0.33
Nodes (4): Phase 04 Public Browsing and Search Review, Error boundary reset() does not refetch; use retry() (Medium), NFR-08 Lighthouse mobile score gap (Medium), Unknown shop slug answers HTTP 200 soft 404 (Medium)

### Community 115 - "Session Change Tests"
Cohesion: 0.50
Nodes (4): app(), change(), cookieValue(), userWithTwoSessions()

## Knowledge Gaps
- **42 isolated node(s):** `RFC-5545`, `apps/web AGENTS.md (Next.js agent rules)`, `Single re-review after fixes`, `Disputed findings section`, `API contract table` (+37 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 790 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `Web Dependencies and UI Kit` to `Auth Forms`, `Shop Settings Forms`, `Barber Dialogs and Photo Manager`, `Barber Dashboard Shell`, `Services Manager UI`, `Barber Calendar Page`, `Barber Dashboard Home`, `Barber Settings Pages`, `Customer Booking Flow`, `Auth Pages`, `Onboarding Wizard`, `Row Actions and User Menu`, `Admin and Auth Layouts`, `Shop Detail Page`, `Date Strip and Slot Grid`, `Barber Bookings List Page`, `Barber Sidebar Tests`, `Booking Sheet and Walk-In`, `Location Picker Map`, `Booking Cards and Actions`, `Barber Shell Tests`, `Favourites and Shops Loading`, `Home Page and Categories`, `Filter Panel`, `Shop Search Results Page`, `Hours Table and Open Badge`, `Search Navigation and Sort`, `Shop Card and Ratings`, `Root Layout and Fonts`, `Pagination`, `Hours Editor`, `My Bookings Page`, `Booking Flow Tests`, `Book Page`, `Web Test Setup`?**
  _High betweenness centrality (0.025) - this node is a cross-community bridge._
- **What connects `RFC-5545`, `apps/web AGENTS.md (Next.js agent rules)`, `Single re-review after fixes` to the rest of the system?**
  _42 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `API Image Store and DB Types` be split into smaller, more focused modules?**
  _Cohesion score 0.06358024691358025 - nodes in this community are weakly interconnected._
- **Why does `drizzle-orm` connect `Database Schema Tables` to `API Image Store and DB Types`, `API Table Usage and Tests`, `Slot Engine`, `Password and Token Crypto`, `Booking Service Rules`, `Favourites Repository`, `DB Client and Migrations`, `Shared Enums and Schema Tests`, `Shops Repository and PG Errors`, `API Dev Dependencies`, `Barber Action Tests`, `Availability Repository`, `Services Repository`, `API Runtime Dependencies`, `Barber Bookings Repository`, `Cancel and Reschedule Tests`, `DB Constraint Tests`, `Auth Integration Tests`, `Booking API Tests`, `Favourites API Tests`, `Slots API Tests`?**
  _High betweenness centrality (0.023) - this node is a cross-community bridge._
- **Should `API Table Usage and Tests` be split into smaller, more focused modules?**
  _Cohesion score 0.0656140350877193 - nodes in this community are weakly interconnected._
- **Why does `Button()` connect `Auth Pages` to `Web Dependencies and UI Kit`, `Auth Forms`, `Shop Settings Forms`, `Barber Dialogs and Photo Manager`, `Barber Dashboard Shell`, `Services Manager UI`, `Barber Calendar Page`, `Barber Dashboard Home`, `Barber Settings Pages`, `Customer Booking Flow`, `Onboarding Wizard`, `Row Actions and User Menu`, `Admin and Auth Layouts`, `Date Strip and Slot Grid`, `Barber Bookings List Page`, `Booking Sheet and Walk-In`, `Booking Cards and Actions`, `Barber Shell Tests`, `Favourites and Shops Loading`, `Home Page and Categories`, `Filter Panel`, `Search Bar and Filters State`, `Pagination`, `Hours Editor`, `Calendar Export and Directions`, `My Bookings Page`, `Book Page`?**
  _High betweenness centrality (0.016) - this node is a cross-community bridge._
- **Should `Database Schema Tables` be split into smaller, more focused modules?**
  _Cohesion score 0.06925418569254185 - nodes in this community are weakly interconnected._