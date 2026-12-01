# Graph Report - barber-booking-app  (2026-11-25)

## Corpus Check
- 266 files · ~379,629 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 4427 nodes · 14623 edges · 151 communities (148 shown, 3 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 230 edges (avg confidence: 0.85)
- Token cost: 359,229 input · 0 output

## Community Hubs (Navigation)
- Cloudinary and Availability API
- Barber Reviews API
- Admin Bookings DB Tests
- Env Config and App Tests
- Admin Pages
- App Factory and Deps
- DB Constraint Tests
- DB Client and Booking Schema
- Auth Pages and Forms
- App Wiring and Auth Middleware
- Barber Dashboard Shell
- Favourites and Rate Limiting
- Booking Controller and Schemas
- Barber Catalog Forms
- Favourites Repository
- Admin Audit Coverage
- Data Table Components
- Bookings Repository
- Barber Booking Actions UI
- Confirm and Cancel Dialogs
- Admin Shell Layout
- Phase 3-4 Specs
- Web Component Tests
- Phase 7-8 Specs
- Booking Flow Page
- Auth Tokens Repository
- Barber Bookings Controller
- Dashboard Charts
- Errors and JWT Tokens
- Admin Log and Banner Tests
- Phase 5-6 Specs
- Slot Generation Service
- Services Controller
- Web Package and Role Choice
- Booking Card Tests
- Public Utility Pages
- Barber Calendar Views
- Shops Controller and Repo
- Favourites Grid Tests
- Onboarding Wizard
- CI Workflow
- Notifications API
- API Dev Dependencies
- Review Moderation API
- TypeScript Configs
- Root Package and Lint
- Admin Shop Approval API
- Admin Catalog Routes
- Admin Detail Pages
- Shop Profile Page
- Rating Summary and Review Form
- Auth Routes and Proxy
- Enums
- Catalog Repository
- Shop Search Results
- Home Page and Categories
- Barber Sidebar Tests
- Admin Logs API
- Booking Sheet and Walk-in
- Phase Workflow Commands
- Auth Layout and Account Pages
- Shop Picker and Notification Bell
- API Dependencies
- Barber Reviews Page
- Date Strip and Slot Grid
- Hours Table
- Shared Workspace Deps
- Open Status Logic
- Web Dev Dependencies
- Seed Data
- Slot Engine
- Favourites and Shops Pages
- Auth Email Templates
- Admin Users and Audit Log
- Slots Repository
- Admin Sidebar Tests
- Architecture Conventions
- Email Sender
- Chat and KB Schema
- Seed Bookings
- Row Actions and User Menu
- Near Me Control
- Next Config and Env
- Barber Bookings Repository
- shadcn Components Config
- Location Picker Map
- Barber Booking Filters
- Phase 2 Auth Review
- Cron Workflow
- Booking Detail View
- Docker Compose
- Admin API Architecture
- Buildplan Booking Rules
- Barber Action Rules
- Cancel Reschedule Tests
- Admin List Pages
- My Bookings
- Active Filter Chips
- Web API Client
- Phase 1 Database Review
- Notifier and Booking Emails
- Notifications Architecture
- Public Schemas
- Nominatim Geocoder
- Slots DB Tests
- Shared Package
- Admin Booking Formatting
- Phase Reviewer Agent
- Drizzle and Seed Setup
- Barber Bookings DB Tests
- Notifier Handlers
- Reminder Service
- Notifications Repository
- Booking Detail Page
- Phase 0 Setup
- Phase 3-5 Reviews
- Root Layout and Theme
- Admin Dashboard
- Walk-in Dialog
- Calendar Export and Directions
- Pagination
- Phase 9 Shop and User Admin
- RAG Chat Pipeline
- Shop Actions
- Barber Review Tests
- Filter Panel
- Booking Architecture
- Phase 9 Admin Spec
- API Scripts
- Seed Booking Tests
- Booking Flow Tests
- RAG Architecture
- Phase 6 Review
- Admin Routing and Constants
- Root Scripts
- Next.js API Rewrite
- Password Reset Tests
- Register Form Tests
- Results Map
- Review Dialog Tests
- Phase 9 Moderation
- Prettier Config
- Web Scripts
- Web Test Setup
- Phase 4 Review
- Guarded Writes and Ingest
- Chat Tables and Help Page
- LLM Clients
- Postgres Error Helpers
- Web Agent Rules
- Environment Variables

## God Nodes (most connected - your core abstractions)
1. `Button()` - 158 edges
2. `react` - 150 edges
3. `lucide-react` - 146 edges
4. `db` - 108 edges
5. `next` - 107 edges
6. `drizzle-orm` - 85 edges
7. `Skeleton()` - 72 edges
8. `@testing-library/react` - 71 edges
9. `ApiError` - 67 edges
10. `express` - 67 edges

## Surprising Connections (you probably didn't know these)
- `Milestones M1-M5` --semantically_similar_to--> `Milestones M1-M5`  [INFERRED] [semantically similar]
  CLAUDE.md → docs/BUILDPLAN.md
- `Cross-phase dependency deferral (e.g. 2.6 -> 8.1)` --conceptually_related_to--> `Three-step phase pipeline (spec -> build -> review)`  [INFERRED]
  docs/BUILDPLAN.md → CLAUDE.md
- `Non-negotiables` --references--> `Same-origin trick: Next.js rewrites /api/* to Express`  [INFERRED]
  CLAUDE.md → docs/ARCHITECTURE.md
- `createPublicShopService()` --calls--> `openStatus()`  [EXTRACTED]
  apps/api/src/modules/shops/public-service.ts → packages/shared/src/time/open-status.ts
- `profile()` --calls--> `openStatus()`  [EXTRACTED]
  apps/api/src/modules/shops/public-service.ts → packages/shared/src/time/open-status.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Auth session lifecycle (rotation, reuse interval, proxy and client refresh)** — docs_specs_phase_02_auth_rotating_refresh_tokens, docs_specs_phase_02_auth_reuse_interval_30s, docs_specs_phase_02_auth_hash_token, docs_specs_phase_02_auth_proxy_ts, docs_specs_phase_02_auth_api_fetch_refresh_once, docs_reviews_phase_02_review_reuse_interval_successor_check [EXTRACTED 1.00]
- **Double-booking prevention (exclusion constraint, savepoint retry, re-check)** — docs_specs_phase_05_booking_slot_taken_23p01, docs_specs_phase_05_booking_savepoint_staff_retry, docs_specs_phase_05_booking_post_bookings, docs_specs_phase_06_barber_bookings_walk_in, docs_specs_phase_05_booking_concurrency_test [EXTRACTED 1.00]
- **Cloudinary signed-upload image pipeline** — docs_specs_phase_03_barber_shop_imagestore, docs_specs_phase_03_barber_shop_verifyimage, docs_specs_phase_03_barber_shop_imageuploader, docs_specs_phase_03_barber_shop_task_3_7_photos, docs_specs_phase_03_barber_shop_task_3_6_staff_crud [EXTRACTED 1.00]
- **Shared public shop rules used by search, profile and favourites** — docs_specs_phase_04_public_browsing_public_visibility_rule, docs_specs_phase_04_public_browsing_bookable_service, docs_specs_phase_04_public_browsing_open_now, docs_specs_phase_04_public_browsing_haversine_distance [EXTRACTED 1.00]
- **Phase pipeline commands, skills and reviewer agent** — _claude_commands_spec_phase_doc, _claude_skills_phase_spec_skill_doc, _claude_commands_build_phase_doc, _claude_skills_phase_build_skill_doc, _claude_commands_review_phase_doc, _claude_skills_phase_review_skill_doc, _claude_agents_phase_reviewer_doc [EXTRACTED 1.00]
- **Double-booking defense layers** — docs_specs_phase_01_database_no_staff_overlap, docs_specs_phase_00_setup_error_handler_mapping, docs_reviews_phase_05_review_layered_race_handling, docs_reviews_phase_05_review_reschedule_customer_lock, docs_reviews_phase_06_review_walk_in_savepoint_fallback [INFERRED 0.85]
- **Guarded conditional UPDATE to prevent lost updates** — docs_specs_phase_05_booking_cancel_reschedule, docs_specs_phase_06_barber_bookings_setstatus [INFERRED 0.85]
- **Pipeline gates along the spec status lifecycle** — _claude_skills_phase_spec_skill_previous_reviewed_gate, _claude_skills_phase_build_skill_approved_spec_gate, _claude_skills_phase_review_skill_implemented_gate, _claude_skills_phase_spec_template_status_lifecycle [INFERRED 0.85]
- **Secret-safe error logging chain** — docs_reviews_phase_01_review_drizzle_params_log_leak, docs_specs_phase_01_database_map_error_cause_chain, docs_specs_phase_02_auth_serialize_error, docs_specs_phase_00_setup_error_handler_mapping [INFERRED 0.85]
- **Components using the guarded UPDATE ... WHERE from-state concurrency pattern** — docs_architecture_guarded_update, docs_architecture_barber_actions, docs_architecture_review_rules, docs_architecture_admin_api, docs_reviews_phase_09_review_shop_rules [EXTRACTED 1.00]
- **Post-commit domain events delivered by the notifier** — docs_architecture_notifier, docs_architecture_booking_events, docs_architecture_review_events, docs_architecture_shop_events, docs_architecture_emailsender, docs_architecture_in_app_notifications [EXTRACTED 1.00]
- **Double-booking prevention (exclusion constraint, transactional create, 409 mapping)** — docs_architecture_no_staff_overlap, docs_architecture_booking_creation, docs_architecture_errorhandler, docs_architecture_default_staff_row, docs_architecture_walk_ins [INFERRED 0.85]
- **Event hooks filled by the Phase 8 notifier** — docs_specs_phase_08_notifications_notifier, docs_specs_phase_08_notifications_bookingevents, docs_specs_phase_07_reviews_reviewevents, docs_specs_phase_08_notifications_shopevents [EXTRACTED 1.00]
- **Review write transaction (lock shop, insert/update, recalc rating)** — docs_specs_phase_07_reviews_task_7_1_create_review, docs_specs_phase_07_reviews_lockshop, docs_specs_phase_07_reviews_recalcshoprating, docs_specs_phase_07_reviews_review_edit_window [EXTRACTED 1.00]
- **Reminder scheduling pipeline** — docs_specs_phase_08_notifications_cron_workflow, docs_specs_phase_08_notifications_enable_local_cron, docs_specs_phase_08_notifications_cronsecret_middleware, docs_specs_phase_08_notifications_reminder_claim_then_send, docs_specs_phase_08_notifications_bookings_reminder_due_idx [EXTRACTED 1.00]
- **RAG answer flow: rewrite, retrieve, fallback or answer, stream, persist** — docs_specs_phase_10_rag_chatbot_chat_pipeline, docs_specs_phase_10_rag_chatbot_llmclients, docs_specs_phase_10_rag_chatbot_retriever, docs_specs_phase_10_rag_chatbot_prompts, docs_specs_phase_10_rag_chatbot_fallback_answer, docs_specs_phase_10_rag_chatbot_sse_frames, docs_specs_phase_10_rag_chatbot_chat_messages_table [EXTRACTED 1.00]
- **Shop chunk sync with status changes and edits** — docs_specs_phase_10_rag_chatbot_shop_indexer, docs_specs_phase_10_rag_chatbot_buildshopdocument, docs_specs_phase_10_rag_chatbot_ingest_service, docs_specs_phase_10_rag_chatbot_touchshop, docs_specs_phase_10_rag_chatbot_reindex_shops_job, docs_specs_phase_10_rag_chatbot_indexable_shop_rule [EXTRACTED 1.00]
- **Audited admin mutation pattern (guarded write + log in same tx)** — docs_specs_phase_09_admin_logadminaction, docs_specs_phase_09_admin_guarded_writes, docs_specs_phase_09_admin_admin_logs_table, docs_specs_phase_09_admin_admin_actions, docs_specs_phase_09_admin_audit_coverage_test [EXTRACTED 1.00]

## Communities (151 total, 3 thin omitted)

### Community 0 - "Cloudinary and Availability API"
Cohesion: 0.04
Nodes (102): ALLOWED_FORMATS, CloudinaryConfig, createCloudinaryStore(), ImageStore, StoredImage, uploadsUnavailable(), createAvailabilityController(), countOverlappingBookings() (+94 more)

### Community 1 - "Barber Reviews API"
Cohesion: 0.04
Nodes (91): createBarberReviewController(), idOf(), barberReviewsSummary(), barberReviewsWhere(), setReplyGuarded(), barberReviewRoutes(), Options, BarberReviewService (+83 more)

### Community 2 - "Admin Bookings DB Tests"
Cohesion: 0.05
Nodes (45): ids, act(), Action, app(), booking(), NOW, app(), barberRoutes() (+37 more)

### Community 3 - "Env Config and App Tests"
Cohesion: 0.04
Nodes (66): CLOUDINARY_KEYS, CRON_SECRET_PLACEHOLDER, DEFAULT_NOMINATIM_USER_AGENT, Env, env, EnvError, envObject, envSchema (+58 more)

### Community 4 - "Admin Pages"
Cohesion: 0.05
Nodes (59): metadata, metadata, metadata, metadata, metadata, metadata, VerifyEmailPage(), BookingsLoading() (+51 more)

### Community 5 - "App Factory and Deps"
Cohesion: 0.04
Nodes (45): createApp(), envGeocoder(), envImageStore(), app(), pool, migrationsFolder, EXPECTED_ENUMS, EXPECTED_TABLES (+37 more)

### Community 6 - "DB Constraint Tests"
Cohesion: 0.06
Nodes (61): at(), booking(), Fixture, SLOT_TAKEN, adminLogs, bookings, bookingServices, categories (+53 more)

### Community 7 - "DB Client and Booking Schema"
Cohesion: 0.05
Nodes (46): db, DbOrTx, DbTx, customers, listBookings(), adminBookingRoutes(), createAdminBookingService(), list() (+38 more)

### Community 8 - "Auth Pages and Forms"
Cohesion: 0.09
Nodes (52): LoginPage(), metadata, metadata, RegisterPage(), metadata, ResetPasswordPage(), ForgotPasswordForm(), FormAlert() (+44 more)

### Community 9 - "App Wiring and Auth Middleware"
Cohesion: 0.09
Nodes (46): AppDeps, defaultDeps, unauthorized(), verifyAccessToken(), authenticate(), authorize(), optionalAuth(), readAccessCookie() (+38 more)

### Community 10 - "Barber Dashboard Shell"
Cohesion: 0.05
Nodes (50): BarberDashboardLayout(), metadata, BarberShell(), MobileTopBar(), ShellSkeleton(), ShopContext, BarberSidebar(), isActive() (+42 more)

### Community 11 - "Favourites and Rate Limiting"
Cohesion: 0.05
Nodes (39): favourites, shopPhotos, app(), addTimeOff(), barberWithShop(), putHours(), app(), at() (+31 more)

### Community 12 - "Booking Controller and Schemas"
Cohesion: 0.05
Nodes (51): createBookingController(), idOf(), BookingService, CreateTimeOffInput, createTimeOffSchema, putShopHoursSchema, ShopHoursDayInput, shopHoursDaySchema (+43 more)

### Community 13 - "Barber Catalog Forms"
Cohesion: 0.09
Nodes (46): MAX, NOUN, BookingRulesForm(), NOTICE_OPTIONS, DURATIONS, FIELDS, Props, serviceFormSchema (+38 more)

### Community 14 - "Favourites Repository"
Cohesion: 0.08
Nodes (45): countFavourites(), countPublicFavourites(), deleteFavourite(), hasFavourite(), insertFavourite(), listPublicFavouriteIds(), lockCustomer(), publicFavourites() (+37 more)

### Community 15 - "Admin Audit Coverage"
Cohesion: 0.06
Nodes (22): Call, call(), Case, CASES, customerId(), reviewId(), ADMIN_ROUTES, ID (+14 more)

### Community 16 - "Data Table Components"
Cohesion: 0.09
Nodes (41): actionErrorMessage(), DataColumn, DataTable(), DataTablePagination(), COLUMNS, detailSummary(), LogList(), ModerationView() (+33 more)

### Community 17 - "Bookings Repository"
Cohesion: 0.07
Nodes (44): noopBookingEvents, ACTIVE, bookingColumns, BookingRow, cancelActiveBooking(), countUpcoming(), findBooking(), hasCustomerOverlap() (+36 more)

### Community 18 - "Barber Booking Actions UI"
Cohesion: 0.10
Nodes (42): metadata, Page(), actionErrorMessage(), BookingActionButtons(), useRunAction(), BookingListCard(), AgendaItem(), BookingBlock() (+34 more)

### Community 19 - "Confirm and Cancel Dialogs"
Cohesion: 0.12
Nodes (41): ReasonField, BarberCancelDialog(), NoShowDialog(), GalleryManager(), shift(), move(), DialogState, StaffManager() (+33 more)

### Community 20 - "Admin Shell Layout"
Cohesion: 0.07
Nodes (38): AdminLayout(), metadata, AdminShell(), MobileTopBar(), ADMIN_NAV, AdminSidebar(), isActiveAdminPath(), NavItem (+30 more)

### Community 21 - "Phase 3-4 Specs"
Cohesion: 0.06
Nodes (39): Phase 03 Spec: Barber onboarding and shop management, POST /auth/change-password, Phase 3 error codes (NOT_OWNER, NO_SHOP, SHOP_INCOMPLETE, PHOTO_LIMIT, ...), ImageStore interface (Cloudinary wrapper, injectable), <ImageUploader> component, <LocationPicker> (Leaflet draggable pin + coordinate inputs), MyShop response type, <ShopStatusBanner> (pending/rejected/suspended) (+31 more)

### Community 22 - "Web Component Tests"
Cohesion: 0.06
Nodes (24): post, router, nav, walkIn, lahore, reason, review, counts (+16 more)

### Community 23 - "Phase 7-8 Specs"
Cohesion: 0.06
Nodes (41): Phase 07 Reviews Spec, /barber/reviews page with RatingSummary, BarberReview / BarberReviewsResponse types, BookingSummary review and canReview fields, lockShop shop row lock, MyReview response type, ReportReviewDialog / ReportReviewButton, Shared review constants (REVIEW_EDIT_DAYS etc.) (+33 more)

### Community 24 - "Booking Flow Page"
Cohesion: 0.08
Nodes (33): Loading(), BookPage(), FlowForSlug(), metadata, Params, BookingFlow(), BookingFlowSkeleton(), Flow() (+25 more)

### Community 25 - "Auth Tokens Repository"
Cohesion: 0.08
Nodes (41): consumeResetToken(), consumeVerifyToken(), findCredentialsByEmail(), findPasswordHashById(), findPublicUserById(), findRefreshTokenByHash(), findRefreshTokenForUpdate(), insertRefreshToken() (+33 more)

### Community 26 - "Barber Bookings Controller"
Cohesion: 0.06
Nodes (38): createBarberBookingController(), idOf(), BarberBookingService, BARBER_ACTIONS_RATE_LIMIT, BARBER_BOOKINGS_PAGE_LIMIT, BARBER_CANCEL_REASON_MIN, CALENDAR_MAX_BOOKINGS, CUSTOMER_CHANGE_CUTOFF_MIN (+30 more)

### Community 27 - "Dashboard Charts"
Cohesion: 0.09
Nodes (36): recharts@^3.8.0, BookingsChart(), ChartTip(), CONFIG, number, pointLabel(), RANGES, trendSummary() (+28 more)

### Community 28 - "Errors and JWT Tokens"
Cohesion: 0.10
Nodes (30): AppError, ACCESS_TOKEN_AUDIENCE, ACCESS_TOKEN_ISSUER, AccessClaims, generateOpaqueToken(), signAccessToken(), user, cookieFor() (+22 more)

### Community 29 - "Admin Log and Banner Tests"
Cohesion: 0.06
Nodes (28): logs, nav, get, post, toast, get, renderShell(), router (+20 more)

### Community 30 - "Phase 5-6 Specs"
Cohesion: 0.07
Nodes (43): Phase 05 Slots and Booking Spec, Book again link, Booking constants (SLOT_STEP_MIN, CUSTOMER_CHANGE_CUTOFF_MIN, MAX_UPCOMING_BOOKINGS), Booking flow /book/[shopSlug], BookingDetail / BookingSummary types, BookingEvents hook, bookingStatusTone / BookingStatusBadge, Customer cancel and reschedule (2 h cutoff) (+35 more)

### Community 31 - "Slot Generation Service"
Cohesion: 0.15
Nodes (36): Db, checkWalkIn(), dateWindowReason(), dayRange(), generateSlots(), localDateOf(), loadBusy(), loadOwnShopForSlots() (+28 more)

### Community 32 - "Services Controller"
Cohesion: 0.08
Nodes (37): createServicesController(), activeStaffIds(), deleteService(), hasBookings(), insertService(), isActiveCategory(), linkStaff(), listServiceItems() (+29 more)

### Community 33 - "Web Package and Role Choice"
Cohesion: 0.10
Nodes (26): name, private, version, OPTIONS, RoleChoiceProps, BookingsFilters(), CalendarToolbar(), Props (+18 more)

### Community 34 - "Booking Card Tests"
Cohesion: 0.08
Nodes (18): get, post, toast, get, patch, shop, toast, get (+10 more)

### Community 35 - "Public Utility Pages"
Cohesion: 0.14
Nodes (23): ForgotPasswordPage(), metadata, NotFound(), ForbiddenPage(), metadata, ShopError(), ShopNotFound(), SwitchAccountButton() (+15 more)

### Community 36 - "Barber Calendar Views"
Cohesion: 0.11
Nodes (35): WalkInDefaults, AgendaList(), BookingCalendar(), buildColumns(), calendarQueryString(), parseCalendarParams(), scrollTarget(), StaffHeader() (+27 more)

### Community 37 - "Shops Controller and Repo"
Cohesion: 0.10
Nodes (34): createShopController(), countActive(), DEFAULT_HOURS, findShopRowByOwner(), hasBookableService(), hasOpenDay(), hhmm(), insertDefaultHours() (+26 more)

### Community 38 - "Favourites Grid Tests"
Cohesion: 0.06
Nodes (27): customer, del, get, post, saved, toast, customer, post (+19 more)

### Community 39 - "Onboarding Wizard"
Cohesion: 0.11
Nodes (26): ActionBar(), ContinueButton(), OnboardingWizard(), goTo(), onSubmitShop(), renderStep(), parseStep(), STEP_TEXT (+18 more)

### Community 40 - "CI Workflow"
Cohesion: 0.05
Nodes (38): env, runs-on, services, steps, timeout-minutes, concurrency, cancel-in-progress, group (+30 more)

### Community 41 - "Notifications API"
Cohesion: 0.08
Nodes (29): notFound(), findNotification(), listForUser(), markRead(), list(), markRead(), notificationNotFound(), NotificationService (+21 more)

### Community 42 - "API Dev Dependencies"
Cohesion: 0.08
Nodes (35): devDependencies, drizzle-kit@^0.31.11, pino-pretty@^13.2.0, supertest@^7.3.2, tsup@^8.5.1, tsx@^4.23.15, @types/bcrypt@^6.0.0, @types/cookie-parser@^1.4.10 (+27 more)

### Community 43 - "Review Moderation API"
Cohesion: 0.09
Nodes (33): createModerationController(), idOf(), baseReviewQuery(), findAdminPhoto(), findAdminReview(), findReviewTarget(), listAdminPhotos(), listAdminReviews() (+25 more)

### Community 44 - "TypeScript Configs"
Cohesion: 0.06
Nodes (31): compilerOptions, types, extends, include, compilerOptions, allowJs, incremental, jsx (+23 more)

### Community 45 - "Root Package and Lint"
Cohesion: 0.09
Nodes (32): typescript@^5.9.3, typescript@^5.9.3, devDependencies, concurrently@^10.0.7, eslint@^9.39.5, eslint-config-prettier@^10.1.8, @eslint/js@^9.39.5, eslint-plugin-react-hooks@^7.1.1 (+24 more)

### Community 46 - "Admin Shop Approval API"
Cohesion: 0.12
Nodes (27): createAdminShopController(), idOf(), findShopState(), transitionShop(), adminShopRoutes(), AdminShopService, createAdminShopService(), act() (+19 more)

### Community 47 - "Admin Catalog Routes"
Cohesion: 0.08
Nodes (26): catalogRoutes(), idOf(), createCatalogService(), adminIdParamsSchema, adminLogListQuerySchema, adminPhotoListQuerySchema, adminReasonSchema, adminReviewListQuerySchema (+18 more)

### Community 48 - "Admin Detail Pages"
Cohesion: 0.13
Nodes (25): AdminShopPage(), metadata, AdminUserPage(), metadata, LogHistory(), columns(), BackLink(), Card() (+17 more)

### Community 49 - "Shop Profile Page"
Cohesion: 0.11
Nodes (24): Loading(), generateMetadata(), minPriceOf(), PageProps, Params, reviewsPageFrom(), Section(), SECTIONS (+16 more)

### Community 50 - "Rating Summary and Review Form"
Cohesion: 0.08
Nodes (26): RatingSummary(), fieldErrors(), ReviewForm(), nameOf(), Props, StarRatingInput(), Harness(), bookingKeys (+18 more)

### Community 51 - "Auth Routes and Proxy"
Cohesion: 0.12
Nodes (23): GUEST_ONLY_PATHS, homeFor(), isGuestOnly(), matchesPrefix(), postAuthTarget(), PROTECTED_PREFIXES, requiredRoleFor(), safeNext() (+15 more)

### Community 52 - "Enums"
Cohesion: 0.13
Nodes (27): bookingActor, bookingStatus, chatRole, chunkSourceType, kbDocumentStatus, shopStatus, userRole, ACTIVE_BOOKING_STATUSES (+19 more)

### Community 53 - "Catalog Repository"
Cohesion: 0.12
Nodes (29): categoryClash(), categoryColumns, cityClash(), cityColumns, cityMatch, findCategory(), findCity(), insertCategory() (+21 more)

### Community 54 - "Shop Search Results"
Cohesion: 0.17
Nodes (25): generateMetadata(), PageProps, Results(), ResultsBody(), ResultsHeader(), ShopsPage(), NoResults(), PageNotFound() (+17 more)

### Community 55 - "Home Page and Categories"
Cohesion: 0.13
Nodes (22): HomePage(), metadata, CategoryChips(), CategoryLinks(), ICONS, HeroSearch(), HeroSearchForm(), HowItWorks() (+14 more)

### Community 56 - "Barber Sidebar Tests"
Cohesion: 0.08
Nodes (22): nav, router, get, nav, router, ROWS, CAL_KEY, get (+14 more)

### Community 57 - "Admin Logs API"
Cohesion: 0.10
Nodes (23): listLogs(), LogFilters, whereOf(), createAdminLogService(), list(), ADMIN_ACTION_LABELS, ADMIN_ACTIONS, ADMIN_TARGET_TYPES (+15 more)

### Community 58 - "Booking Sheet and Walk-in"
Cohesion: 0.23
Nodes (22): BookingDetails(), BookingSheet(), Harness(), WalkInDialog(), Props, RescheduleDialog(), FilterSheet(), Sheet() (+14 more)

### Community 59 - "Phase Workflow Commands"
Cohesion: 0.10
Nodes (18): /build-phase command, /spec-phase command, Base commit recorded in spec header, phase-build skill, phase-spec skill, API contract table, Phase spec template, Spec Implementation notes section (+10 more)

### Community 60 - "Auth Layout and Account Pages"
Cohesion: 0.15
Nodes (18): AuthLayout(), Loading(), metadata, MyBookingsPage(), Loading(), Loading(), metadata, MyReviewsPage() (+10 more)

### Community 61 - "Shop Picker and Notification Bell"
Cohesion: 0.15
Nodes (19): PickedShop, ShopPicker(), badgeText(), NotificationBell(), NotificationItem(), relativeTime(), Popover(), PopoverContent() (+11 more)

### Community 62 - "API Dependencies"
Cohesion: 0.08
Nodes (26): dependencies, bcrypt@^6.0.0, cloudinary@^2.11.0, cookie-parser@^1.4.7, cors@^2.8.6, drizzle-orm@^0.45.4, express@^5.3.0, express-rate-limit@^8.7.4 (+18 more)

### Community 63 - "Barber Reviews Page"
Cohesion: 0.15
Nodes (20): ReviewsLoading(), metadata, Page(), BarberReviewCard(), Props, BarberReviews(), BarberReviewsSkeleton(), REPLY_OPTIONS (+12 more)

### Community 64 - "Date Strip and Slot Grid"
Cohesion: 0.18
Nodes (21): DateStrip(), Props, emptyDayMessage(), Props, SlotGrid(), base, slots, noop() (+13 more)

### Community 65 - "Hours Table"
Cohesion: 0.19
Nodes (17): formatClosure(), HoursTable(), { hours }, OpenBadge(), OpenStatus(), RatingStars(), ShopCard(), ShopHero() (+9 more)

### Community 66 - "Shared Workspace Deps"
Cohesion: 0.08
Nodes (25): @barber/shared@*, date-fns@^4.4.0, date-fns-tz@^3.2.0, @barber/shared, date-fns, date-fns-tz, dependencies, @barber/shared@* (+17 more)

### Community 67 - "Open Status Logic"
Cohesion: 0.16
Nodes (22): ALL_CLOSED, base, OPEN_STATUS_CASES, OpenStatusCase, STANDARD_HOURS, covering(), formatterFor(), formatters (+14 more)

### Community 68 - "Web Dev Dependencies"
Cohesion: 0.09
Nodes (24): devDependencies, shadcn@^4.23.0, tailwindcss@4.3.3, @tailwindcss/turbopack@4.3.3, @testing-library/dom@^10.4.2, @testing-library/jest-dom@^7.0.1, @testing-library/react@^16.3.3, @testing-library/user-event@^14.6.12 (+16 more)

### Community 69 - "Seed Data"
Cohesion: 0.12
Nodes (20): SeedShopInput, ADMIN, BARBERS, BaseService, CATEGORIES, CategorySlug, CITIES, MON_SAT (+12 more)

### Community 70 - "Slot Engine"
Cohesion: 0.13
Nodes (18): EngineInput, EngineResult, EngineSlot, isOnSlotGrid(), openingWindow(), input(), openAllWeek(), pk() (+10 more)

### Community 71 - "Favourites and Shops Pages"
Cohesion: 0.19
Nodes (16): FavouritesPage(), metadata, Loading(), ShopsLoading(), FavouritesGrid(), pageFrom(), FavouriteButton(), favouriteNavigation (+8 more)

### Community 72 - "Auth Email Templates"
Cohesion: 0.25
Nodes (18): RenderedEmail, passwordResetEmail(), verifyEmail(), appLink(), detailsTable(), EMAIL_COLORS, escapeHtml(), HTML_ESCAPES (+10 more)

### Community 73 - "Admin Users and Audit Log"
Cohesion: 0.16
Nodes (20): logAdminAction(), historyOf(), createAdminUserController(), idOf(), findUser(), listUsers(), setUserActive(), toItem() (+12 more)

### Community 74 - "Slots Repository"
Cohesion: 0.16
Nodes (20): hhmm(), HoursJson, loadCandidateStaff(), loadServices(), loadShopForSlots(), ServiceRow, SlotShop, slotShopColumns (+12 more)

### Community 75 - "Admin Sidebar Tests"
Cohesion: 0.10
Nodes (14): mockApi(), nav, signedInAs(), user, get, post, search, get (+6 more)

### Community 76 - "Architecture Conventions"
Cohesion: 0.12
Nodes (19): ARCHITECTURE.md (single source of truth for how the app is built), Next.js Cache Components for public SEO pages ('use cache', cacheLife minutes, Suspense), cities table (Phase 9) driving GET /shops/cities, Cloudinary signed uploads (POST /uploads/signature, server-verified publicId), Database conventions (uuid PKs, timestamptz UTC, numeric(10,2) PKR, soft delete), Free deployment (Vercel -> Render -> Neon, Cloudinary, Gemini, Resend), Drizzle ORM + drizzle-kit, Frontend conventions (Server Components, TanStack Query, RHF + Zod, shadcn/ui) (+11 more)

### Community 77 - "Email Sender"
Cohesion: 0.15
Nodes (14): envEmailSender(), createConsoleSender(), createEmailSender(), createResendSender(), createSmtpSender(), EmailDeliveryError, EmailMessage, EmailSender (+6 more)

### Community 78 - "Chat and KB Schema"
Cohesion: 0.14
Nodes (14): seedReviewCreatedAt(), shiftDate(), COVER_IMAGES, GALLERY_IMAGES, STAFF_IMAGES, ALL_TABLES, byEmail(), countRows() (+6 more)

### Community 79 - "Seed Bookings"
Cohesion: 0.12
Nodes (19): buildSeedBookings(), BuildSeedBookingsInput, Busy, finalStatus(), mulberry32(), pick(), planFor(), PlanItem (+11 more)

### Community 80 - "Row Actions and User Menu"
Cohesion: 0.17
Nodes (9): BookingRowActions(), MenuLink, ROLE_LINKS, DropdownMenu(), DropdownMenuContent(), DropdownMenuItem(), DropdownMenuLabel(), DropdownMenuSeparator() (+1 more)

### Community 81 - "Near Me Control"
Cohesion: 0.19
Nodes (15): MESSAGES, NearMeControl(), noop(), roundCoordinate(), Failure, renderWith(), router, Success (+7 more)

### Community 82 - "Next Config and Env"
Cohesion: 0.12
Nodes (11): dotenv@^18.0.10, repoRoot, nextConfig, repoRoot, @next/env@^16.4.6, child, here, nextBin (+3 more)

### Community 83 - "Barber Bookings Repository"
Cohesion: 0.16
Nodes (19): BarberRow, calendarStaff(), columns, dashboardCounts(), dayBookings(), escapeLike(), findBarberBooking(), ListFilters (+11 more)

### Community 84 - "shadcn Components Config"
Cohesion: 0.10
Nodes (19): aliases, components, hooks, lib, ui, utils, iconLibrary, registries (+11 more)

### Community 85 - "Location Picker Map"
Cohesion: 0.17
Nodes (16): react-dom@19.3.0, ClickToMove(), DEFAULT_CENTER, FollowPin(), LatLng, LocationPickerMap(), FitBounds(), Located (+8 more)

### Community 86 - "Barber Booking Filters"
Cohesion: 0.21
Nodes (17): BarberBookings(), BookingFilters, DEFAULT_FILTERS, filtersToQuery(), filtersToUrl(), isDefaultFilters(), MIN_SEARCH, parseFilters() (+9 more)

### Community 87 - "Phase 2 Auth Review"
Cohesion: 0.18
Nodes (18): Drizzle query params leak into 500 logs (Medium), Phase 02 Authentication and RBAC Review, Forgot-password timing reveals registered email (Low), Stale-token logout race triggers global revoke (Low), Reuse interval requires active successor (Medium fix), updated_at dispute ($onUpdate), authenticate / optionalAuth / authorize middleware, Phase 02 Authentication and RBAC Specification (+10 more)

### Community 88 - "Cron Workflow"
Cohesion: 0.10
Nodes (19): concurrency, cancel-in-progress, group, API_URL, CRON_SECRET, jobs, reminders, name (+11 more)

### Community 89 - "Booking Detail View"
Cohesion: 0.27
Nodes (14): ShopsError(), DirectionsLink(), ACTOR_LABELS, Props, BookingNotFound(), BookingSuccess(), TopRatedGrid(), TopRatedShops() (+6 more)

### Community 90 - "Docker Compose"
Cohesion: 0.11
Nodes (18): container_name, environment, healthcheck, image, ports, restart, volumes, POSTGRES_DB (+10 more)

### Community 91 - "Admin API Architecture"
Cohesion: 0.15
Nodes (18): Admin API router /api/v1/admin (authenticate + authorize admin + noStore), Express middleware authenticate / optionalAuth / authorize(...roles), logAdminAction / admin_logs row in same transaction, Admin moderation (keep/hide/unhide, moderated_at queue), recalcShopRating(tx, shopId) under lockShop, ReviewEvents (created, replied), Review rules (own completed booking once, 7-day edit, barber reply, reports), ShopEvents (approved, rejected, suspended, reactivated) (+10 more)

### Community 92 - "Buildplan Booking Rules"
Cohesion: 0.18
Nodes (17): no_staff_overlap EXCLUDE constraint (btree_gist tstzrange), Walk-in bookings (POST /barber/bookings/walk-in), Pages by priority, Phase 0 - Project setup, Phase 1 - Database, Phase 10 - RAG chatbot (M4), Phase 11 - Polish, Phase 12 - Deployment (M5) (+9 more)

### Community 93 - "Barber Action Rules"
Cohesion: 0.18
Nodes (14): canTransition(), ACTION_TARGET, actionError(), ActionSubject, assertBarberAction(), barberActions(), bookingNotStarted(), bookingStarted() (+6 more)

### Community 94 - "Cancel Reschedule Tests"
Cohesion: 0.15
Nodes (15): app(), bookAt(), cancel(), Deps, iso(), move(), newCustomer(), NOW (+7 more)

### Community 95 - "Admin List Pages"
Cohesion: 0.16
Nodes (16): AdminBookingsPage(), AdminCategoriesPage(), metadata, AdminLogsPage(), AdminModerationPage(), AdminShopsPage(), AdminUsersPage(), AdminPageHeader() (+8 more)

### Community 96 - "My Bookings"
Cohesion: 0.19
Nodes (16): BookingCard(), MyBookings(), pageFrom(), TABS, RescheduleBody(), MY_BOOKINGS_PAGE_SIZE, retryUnlessClientError(), SlotsArgs (+8 more)

### Community 97 - "Active Filter Chips"
Cohesion: 0.18
Nodes (13): ActiveFilters(), Chip, filterChips(), categories, renderWith(), router, SearchNavigation, SearchNavigationContext (+5 more)

### Community 98 - "Web API Client"
Cohesion: 0.18
Nodes (14): ApiErrorCode, apiFetch(), isBrowser(), navigation, NO_REFRESH_PATHS, onAuthFailure(), readJson(), refreshSession() (+6 more)

### Community 99 - "Phase 1 Database Review"
Cohesion: 0.18
Nodes (13): Phase 01 Database Review, Seeded barber replies timestamped after now (Low), Neon cold-connection test flakiness, Phase 01 Database Specification, document_chunks vector(768) with HNSW index, mapError DrizzleQueryError cause-chain fix, refresh_tokens table (rotation chain), review_reports table (+5 more)

### Community 100 - "Notifier and Booking Emails"
Cohesion: 0.18
Nodes (14): JobLabel, Notifier, NotifierDeps, bookingEmail(), BookingEmailInput, BookingEmailKind, Copy, copyFor() (+6 more)

### Community 101 - "Notifications Architecture"
Cohesion: 0.17
Nodes (17): EmailSender / createEmailSender (console | resend | smtp), In-app notifications bell (polls GET /notifications every 60 s, unreadCount), Notifier createNotifier (setImmediate queue, drain()), Reminder job claim-then-send (FOR UPDATE SKIP LOCKED, at most once), C: drive full - TEMP/TMP/npm cache on F:, First CI runs unconfirmed (tasks 0.3, 0.6 pending push), Known issues / blockers / TODO, Open live Chrome checks for Phases 7-9 (need npm run db:seed) (+9 more)

### Community 102 - "Public Schemas"
Cohesion: 0.14
Nodes (14): favouriteParamsSchema, FAVOURITES_MAX, MIN_RATINGS, RADIUS_KM, searchRuleIssues(), SearchShape, SHOP_MAP_LIMIT, SHOP_SEARCH_DEFAULT_LIMIT (+6 more)

### Community 103 - "Nominatim Geocoder"
Cohesion: 0.21
Nodes (10): createNominatimGeocoder(), callUpstream(), Geocoder, GeocodeUnavailableError, NominatimItem, NominatimOptions, okBody, toResults() (+2 more)

### Community 104 - "Slots DB Tests"
Cohesion: 0.16
Nodes (10): addBooking(), app(), getSlots(), iso(), NOW, pk(), app(), NOW (+2 more)

### Community 105 - "Shared Package"
Cohesion: 0.14
Nodes (15): dependencies, zod@^4.6.7, devDependencies, vitest@^4.1.12, exports, ./open-status-cases, vitest, zod (+7 more)

### Community 106 - "Admin Booking Formatting"
Cohesion: 0.33
Nodes (10): bookingCustomer(), bookingWhen(), serviceList(), zoneHint(), ACTOR, BookingDetailSheet(), BookingList(), columns() (+2 more)

### Community 107 - "Phase Reviewer Agent"
Cohesion: 0.19
Nodes (8): phase-reviewer agent, /review-phase command, Disputed findings section, phase-review skill, Single re-review after fixes, Error shape { error: { code, message, details? } } and AppError, Central errorHandler (AppError, ZodError->400, 23P01->409 SLOT_TAKEN, 23505->409), Definition of done (every task)

### Community 108 - "Drizzle and Seed Setup"
Cohesion: 0.32
Nodes (8): loadDotenvFile(), describe(), assertSeedAllowed(), DEFAULT_DEMO_PASSWORD, SEED_REFUSED_MESSAGE, seedPassword(), SeedRefusedError, main()

### Community 109 - "Barber Bookings DB Tests"
Cohesion: 0.15
Nodes (8): app(), get(), ids, NOW, ids, list(), NOW, Paginated

### Community 110 - "Notifier Handlers"
Cohesion: 0.32
Nodes (13): appWith(), clip(), createNotifier(), bookingHandler(), bookingPlan(), bookingRows(), enqueue(), insertRows() (+5 more)

### Community 111 - "Reminder Service"
Cohesion: 0.25
Nodes (12): createReminderService(), run(), runWindow(), sendOne(), ReminderRunResult, ReminderService, ReminderServiceDeps, CLAIM_LIMIT (+4 more)

### Community 112 - "Notifications Repository"
Cohesion: 0.14
Nodes (13): BookingParties, customerUser, findReviewForNotification(), findShopOwner(), insertNotifications(), markAllRead(), NewNotification, notificationColumns (+5 more)

### Community 113 - "Booking Detail Page"
Cohesion: 0.21
Nodes (11): Loading(), BookingDetailPage(), DetailForId(), metadata, Params, BookingSuccessPage(), metadata, Params (+3 more)

### Community 114 - "Phase 0 Setup"
Cohesion: 0.23
Nodes (10): CI green on push criterion, Phase 00 Project Setup Review, npm ci jsdom override conflict (High), Phase 00 Project Setup Specification, HealthResponse shape for 200 and 503, Task 0.1 Monorepo with npm workspaces, Task 0.2 TypeScript strict, ESLint, Prettier, env files, Task 0.3 Docker Compose Postgres with pgvector (+2 more)

### Community 115 - "Phase 3-5 Reviews"
Cohesion: 0.15
Nodes (10): Phase 03 Barber Onboarding and Shop Management Review, Nominatim 403 for Node.js requests (environment), Per-route 401/403 test coverage gap (Medium), Touch targets under 44 px (Medium), Forms not on React Hook Form, unrecorded deviation (Medium), Phase 05 Slots and Booking Review, isUpcoming() for past active bookings (Medium, fixed), Reschedule missing customer lock (Medium, fixed) (+2 more)

### Community 116 - "Root Layout and Theme"
Cohesion: 0.23
Nodes (9): next-themes@^0.4.6, inter, metadata, playfair, RootLayout(), makeQueryClient(), Providers(), Toaster() (+1 more)

### Community 117 - "Admin Dashboard"
Cohesion: 0.27
Nodes (9): AdminHomePage(), metadata, AdminDashboard(), number, StatCard(), StatCards(), TopShops(), useAdminStats() (+1 more)

### Community 118 - "Walk-in Dialog"
Cohesion: 0.29
Nodes (10): formSchema, Props, WalkInBody(), WalkInForm, Checkbox(), useCreateWalkIn(), nextWalkInStart(), walkInEnd() (+2 more)

### Community 119 - "Calendar Export and Directions"
Cohesion: 0.32
Nodes (10): AddToCalendarButton(), buildIcs(), directionsUrl(), encoder, escapeIcsText(), foldIcsLine(), icsFileName(), icsTime() (+2 more)

### Community 120 - "Pagination"
Cohesion: 0.38
Nodes (11): pageWindow(), ResultsPagination(), buttonVariants, Pagination(), PaginationContent(), PaginationEllipsis(), PaginationItem(), PaginationLink() (+3 more)

### Community 121 - "Phase 9 Shop and User Admin"
Cohesion: 0.22
Nodes (11): revokeAllForUser (refresh token revocation), ShopEvents (approved, rejected, suspended, reactivated), Task 9.2 Shop approval, Task 9.3 User management (deactivate/reactivate), buildShopDocument (public shop text), ChunkMetadata (city, area, serviceTags, min/maxPrice, url), document_chunks table (768-dim, HNSW), POST /jobs/reindex-shops (cron secret) (+3 more)

### Community 122 - "RAG Chat Pipeline"
Cohesion: 0.19
Nodes (11): Phase 10 RAG Chatbot Specification, CHAT_MIN_SIMILARITY = 0.75, chat-service answer pipeline, Chat rate limit 20/min userOrIp, Milestone M4 (RAG chatbot live), prompts.ts (citation rule, injection guard), SSE frames (meta, token, sources, done, error), Task 10.5 POST /chat (SSE) (+3 more)

### Community 123 - "Shop Actions"
Cohesion: 0.25
Nodes (10): ConfirmActionDialog(), setup(), allowedActions(), Config, CONFIG, description(), ShopActions(), ShopActionName (+2 more)

### Community 124 - "Barber Review Tests"
Cohesion: 0.20
Nodes (9): patch, post, toast, get, nav, response(), router, summary (+1 more)

### Community 125 - "Filter Panel"
Cohesion: 0.29
Nodes (8): FilterFields(), FilterOptions, FilterPanel(), PriceRange(), options, renderWith(), router, toNumber()

### Community 126 - "Booking Architecture"
Cohesion: 0.20
Nodes (11): Barber booking actions (confirm/complete/no-show/cancel, rules.ts assertBarberAction), Booking creation in one transaction (POST /bookings, customer lock, savepoint per staff, 23P01 -> SLOT_TAKEN), BookingEvents hook (created, cancelled, rescheduled, confirmed) after commit, Customer cancel/reschedule rules (2 h window, CHANGE_WINDOW_CLOSED), Email verification (24 h single-use link, required only for POST /bookings), Slot generation algorithm (15-min grid, shop hours minus time off, min notice, max days ahead), slot-engine.ts pure functions generateSlots / canTransition, Booking status transitions (pending -> confirmed|cancelled, confirmed -> completed|cancelled|no_show) (+3 more)

### Community 127 - "Phase 9 Admin Spec"
Cohesion: 0.24
Nodes (10): Phase 09 Admin Panel Specification, admin_logs table, AdminStats / GET /admin/stats, Milestone M3 (feature-complete without AI), PLATFORM_TIMEZONE (Asia/Karachi), Task 9.5 Admin dashboard (stats, chart, top shops), Task 9.6 Admin bookings list, Task 9.8 Activity log viewer (+2 more)

### Community 128 - "API Scripts"
Cohesion: 0.20
Nodes (10): scripts, build, db:generate, db:migrate, db:seed, db:studio, dev, start (+2 more)

### Community 129 - "Seed Booking Tests"
Cohesion: 0.22
Nodes (8): SeedBooking, local(), minutesOfDay(), NOW, shops, CUSTOMERS, DEFAULT_SEED, SEED_TIMEZONE

### Community 130 - "Booking Flow Tests"
Cohesion: 0.24
Nodes (8): continueButton(), get, heading(), nav, post, shop, toast, toConfirmStep()

### Community 131 - "RAG Architecture"
Cohesion: 0.24
Nodes (10): Job endpoints protected by x-cron-secret (GitHub Actions cron every 15 min), Gemini embeddings gemini-embedding-001 (768 dims), lib/llm.ts swappable model (LLM_PROVIDER, LLM_MODEL, EMBEDDING_MODEL, EMBEDDING_DIM), RAG answer flow POST /chat SSE (condense, filters, retrieve, CHAT_MIN_SIMILARITY, cite sources), RAG chatbot (modules/chat, LangChain.js, document_chunks vector(768)), RAG ingestion (RecursiveCharacterTextSplitter ~1000 chars / 150 overlap, metadata jsonb), POST /jobs/reindex-shops (re-embed shops with updated_at > indexed_at), Phase 10 RAG chatbot spec (Draft, migration 0008_chat, LLM_PROVIDER=fake) (+2 more)

### Community 132 - "Phase 6 Review"
Cohesion: 0.31
Nodes (6): Calendar and walk-in load the shop twice (Low), Phase 06 Barber Booking Management Review, Optimistic rollback restores only failed booking (Low, fixed), errorHandler error mapping (23P01 to SLOT_TAKEN), no_staff_overlap exclusion constraint, Task 1.3 Constraints, checks and special indexes

### Community 133 - "Admin Routing and Constants"
Cohesion: 0.33
Nodes (9): ADMIN_ACTIONS / ADMIN_TARGET_TYPES constants, AdminShell / AdminSidebar (ADMIN_NAV), adminRoutes router (authenticate, authorize admin, noStore), admin-audit-coverage / admin-roles table-driven tests, ConfirmActionDialog, Admin DataTable (cards below md), logAdminAction audit helper, Task 9.1 Admin layout + admin_logs helper (+1 more)

### Community 134 - "Root Scripts"
Cohesion: 0.22
Nodes (9): scripts, build, db:migrate, db:seed, dev, format, lint, test (+1 more)

### Community 135 - "Next.js API Rewrite"
Cohesion: 0.29
Nodes (7): LayoutProps typecheck failure on clean checkout (High), Off-token bg-white Resubmit button breaks dark mode (Medium), apiFetch wrapper and ApiError, Task 0.5 Next.js skeleton, /api rewrite, home health check, apiFetch refresh-once on 401, proxy.ts route protection with in-proxy refresh, Task 2.4 Route protection, /403, auto refresh

### Community 136 - "Password Reset Tests"
Cohesion: 0.29
Nodes (5): post, router, search, toast, TOKEN

### Community 137 - "Register Form Tests"
Cohesion: 0.29
Nodes (3): post, router, search

### Community 138 - "Results Map"
Cohesion: 0.38
Nodes (6): hasPoint(), MapPoint, Located, ResultsMap(), ResultsMapInner, ShopCard

### Community 139 - "Review Dialog Tests"
Cohesion: 0.29
Nodes (6): ReviewTarget, base, createTarget, patch, post, toast

### Community 140 - "Phase 9 Moderation"
Cohesion: 0.29
Nodes (6): cities table, Migration 0007_admin (cities, moderated_at, indexes), recalcShopRating under lockShop, Task 9.4 Review and photo moderation, Task 9.7 Categories and cities, touchShop (bump shops.updated_at)

### Community 141 - "Prettier Config"
Cohesion: 0.29
Nodes (6): plugins, printWidth, semi, singleQuote, tailwindStylesheet, trailingComma

### Community 142 - "Web Scripts"
Cohesion: 0.33
Nodes (6): scripts, build, dev, start, test, typecheck

### Community 144 - "Phase 4 Review"
Cohesion: 0.33
Nodes (4): Phase 04 Public Browsing and Search Review, Error boundary reset() does not refetch; use retry() (Medium), NFR-08 Lighthouse mobile score gap (Medium), Unknown shop slug answers HTTP 200 soft 404 (Medium)

### Community 145 - "Guarded Writes and Ingest"
Cohesion: 0.33
Nodes (3): RecursiveCharacterTextSplitter 1000 chars / 150 overlap, createIngestService (indexSource, removeSource, indexKbDocument), Task 10.2 Ingestion service

### Community 146 - "Chat Tables and Help Page"
Cohesion: 0.40
Nodes (4): chat_messages table, kb_documents table, Migration 0008_chat (question_id, top_score, show_in_help), Task 10.7 /help page

### Community 147 - "LLM Clients"
Cohesion: 0.50
Nodes (4): createFakeLlm (FNV-1a hashed embeddings), EmbeddingDimensionError (768-dim check), LlmClients / createLlm, Task 10.1 lib/llm.ts models from env + fakes

### Community 148 - "Postgres Error Helpers"
Cohesion: 0.83
Nodes (3): isExclusionViolation(), isUniqueViolation(), pgError()

## Knowledge Gaps
- **72 isolated node(s):** `RFC-5545`, `Error boundary reset() does not refetch; use retry() (Medium)`, `NFR-08 Lighthouse mobile score gap (Medium)`, `Unknown shop slug answers HTTP 200 soft 404 (Medium)`, `<ImageUploader> component` (+67 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1171 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `Web Package and Role Choice` to `Booking Flow Tests`, `Admin Pages`, `Auth Pages and Forms`, `Barber Dashboard Shell`, `Barber Catalog Forms`, `Web Test Setup`, `Data Table Components`, `Barber Booking Actions UI`, `Confirm and Cancel Dialogs`, `Admin Shell Layout`, `Web Component Tests`, `Booking Flow Page`, `Dashboard Charts`, `Admin Log and Banner Tests`, `Public Utility Pages`, `Barber Calendar Views`, `Onboarding Wizard`, `Admin Detail Pages`, `Shop Profile Page`, `Rating Summary and Review Form`, `Shop Search Results`, `Home Page and Categories`, `Booking Sheet and Walk-in`, `Auth Layout and Account Pages`, `Shop Picker and Notification Bell`, `Barber Reviews Page`, `Date Strip and Slot Grid`, `Hours Table`, `Shared Workspace Deps`, `Favourites and Shops Pages`, `Row Actions and User Menu`, `Near Me Control`, `Location Picker Map`, `Barber Booking Filters`, `Booking Detail View`, `Admin List Pages`, `Active Filter Chips`, `Admin Booking Formatting`, `Booking Detail Page`, `Root Layout and Theme`, `Admin Dashboard`, `Walk-in Dialog`, `Pagination`, `Shop Actions`, `Filter Panel`?**
  _High betweenness centrality (0.041) - this node is a cross-community bridge._
- **What connects `RFC-5545`, `Error boundary reset() does not refetch; use retry() (Medium)`, `NFR-08 Lighthouse mobile score gap (Medium)` to the rest of the system?**
  _72 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Cloudinary and Availability API` be split into smaller, more focused modules?**
  _Cohesion score 0.03749531308586427 - nodes in this community are weakly interconnected._
- **Why does `drizzle-orm` connect `DB Constraint Tests` to `Cloudinary and Availability API`, `Barber Reviews API`, `Admin Bookings DB Tests`, `App Factory and Deps`, `DB Client and Booking Schema`, `Favourites and Rate Limiting`, `Favourites Repository`, `Admin Audit Coverage`, `Bookings Repository`, `Auth Tokens Repository`, `Errors and JWT Tokens`, `Shops Controller and Repo`, `API Dev Dependencies`, `Review Moderation API`, `Enums`, `Catalog Repository`, `Admin Logs API`, `API Dependencies`, `Slots Repository`, `Chat and KB Schema`, `Barber Bookings Repository`, `Cancel Reschedule Tests`, `Slots DB Tests`, `Barber Bookings DB Tests`, `Reminder Service`, `Notifications Repository`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._
- **Should `Barber Reviews API` be split into smaller, more focused modules?**
  _Cohesion score 0.040774719673802244 - nodes in this community are weakly interconnected._
- **Why does `typescript` connect `Root Package and Lint` to `Web Package and Role Choice`, `API Dev Dependencies`?**
  _High betweenness centrality (0.024) - this node is a cross-community bridge._
- **Should `Admin Bookings DB Tests` be split into smaller, more focused modules?**
  _Cohesion score 0.04698672114402452 - nodes in this community are weakly interconnected._