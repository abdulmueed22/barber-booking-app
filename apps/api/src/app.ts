import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Router, type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { DEFAULT_NOMINATIM_USER_AGENT, env } from './config/env';
import { db, pingDb } from './db/client';
import { createCloudinaryStore, type ImageStore } from './lib/cloudinary';
import { createEmailSender, type EmailSender } from './lib/email';
import { createNominatimGeocoder, type Geocoder } from './lib/geocode';
import { logger } from './lib/logger';
import { authenticate, authorize } from './middleware/auth';
import { errorHandler } from './middleware/errorHandler';
import { noStore } from './middleware/noStore';
import { notFound } from './middleware/notFound';
import { requestId } from './middleware/requestId';
import type { DeliverResetLink } from './modules/auth/reset-link';
import { adminRoutes } from './modules/admin/routes';
import { authRoutes } from './modules/auth/routes';
import type { BookingEvents } from './modules/bookings/events';
import { bookingRoutes } from './modules/bookings/routes';
import { availabilityRoutes } from './modules/availability/routes';
import { barberDashboardRoutes } from './modules/barber-bookings/dashboard-routes';
import { barberBookingRoutes } from './modules/barber-bookings/routes';
import { slotRoutes } from './modules/availability/slots-routes';
import { createSlotsService } from './modules/availability/slots-service';
import { categoryRoutes } from './modules/categories/routes';
import { cityRoutes } from './modules/cities/routes';
import { favouriteRoutes } from './modules/favourites/routes';
import { geocodeRoutes } from './modules/geocode/routes';
import { healthRoutes } from './modules/health/routes';
import { jobRoutes } from './modules/jobs/routes';
import { notificationRoutes } from './modules/notifications/routes';
import { photoRoutes } from './modules/photos/routes';
import { servicesRoutes } from './modules/services/routes';
import { barberReviewRoutes } from './modules/reviews/barber-routes';
import type { ReviewEvents } from './modules/reviews/events';
import { reviewRouters } from './modules/reviews/routes';
import type { ShopEvents } from './modules/shops/events';
import { reindexOnShopChange } from './modules/chat/barber-hook';
import { chatRoutes, kbPublicRoutes } from './modules/chat/routes';
import { disabledChatRuntime, type ChatRuntime } from './modules/chat/runtime';
import { publicShopRoutes } from './modules/shops/public-routes';
import { shopRoutes } from './modules/shops/routes';
import { staffRoutes } from './modules/staff/routes';
import { uploadRoutes } from './modules/uploads/routes';
import type { GoogleOAuth } from './lib/google-oauth';

export type AppDeps = {
  pingDb: () => Promise<void>;
  /** Tests capture reset links here instead of reading logs. */
  deliverResetLink?: DeliverResetLink;
  /** Cloudinary in production; tests pass a FakeImageStore. */
  imageStore?: ImageStore;
  /** Nominatim in production; tests pass a stub so they never call it. */
  geocoder?: Geocoder;
  /** Clock for slot and booking rules. Tests pin it. */
  now?: () => Date;
  /** Booking side effects (emails in 8.2). Tests pass a spy; default is a no-op. */
  bookingEvents?: BookingEvents;
  /** Review side effects (in-app notifications in 8.3). Default is a no-op. */
  reviewEvents?: ReviewEvents;
  /** Shop approve/reject side effects (8.2). Admin routes (9.2) call them; default is a no-op. */
  shopEvents?: ShopEvents;
  /** `x-cron-secret` for `/jobs/*`. Defaults to `CRON_SECRET`; `null` = jobs disabled (503). */
  cronSecret?: string | null;
  /** Auth emails (reset and verify links). Defaults to the `EMAIL_PROVIDER` sender; tests pass a memory sender. */
  emailSender?: EmailSender;
  /** Phase 10 chatbot: models, ingestion and shop indexer. Default: disabled (tests opt in); server.ts passes it. */
  chat?: ChatRuntime;
  /** Task 11.6: Google sign-in client. Default: from GOOGLE_CLIENT_ID/SECRET; `null` = off. Tests pass a fake. */
  google?: GoogleOAuth | null;
};

/** One geocoder per process, so the 1 request per second queue and the cache are shared. */
let sharedGeocoder: Geocoder | undefined;
function envGeocoder(): Geocoder {
  sharedGeocoder ??= createNominatimGeocoder({
    userAgent: env.NOMINATIM_USER_AGENT ?? DEFAULT_NOMINATIM_USER_AGENT,
    countryCodes: env.GEOCODE_COUNTRY_CODES,
  });
  return sharedGeocoder;
}

/** One email sender per process (the SMTP provider keeps a pooled connection). */
let sharedEmailSender: EmailSender | undefined;
export function envEmailSender(): EmailSender {
  sharedEmailSender ??= createEmailSender(env, logger);
  return sharedEmailSender;
}

function envImageStore(): ImageStore {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = env;
  return createCloudinaryStore(
    CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET
      ? {
          cloudName: CLOUDINARY_CLOUD_NAME,
          apiKey: CLOUDINARY_API_KEY,
          apiSecret: CLOUDINARY_API_SECRET,
        }
      : undefined,
  );
}

const defaultDeps: AppDeps = { pingDb };

/** Builds the Express app without listening, so tests can import it. */
export function createApp(deps: AppDeps = defaultDeps): Express {
  const app = express();
  const imageStore = deps.imageStore ?? envImageStore();
  const chat = deps.chat ?? disabledChatRuntime(db, logger);
  // Proxy hops in front of the API (1 = the Next.js rewrite locally), so req.ip is the browser's IP.
  app.set('trust proxy', env.TRUST_PROXY_HOPS);

  app.use(requestId);
  app.use(pinoHttp({ logger, genReqId: (req) => req.id }));
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  const v1 = Router();
  v1.use(healthRoutes(deps));
  v1.use('/categories', categoryRoutes());
  v1.use('/cities', cityRoutes());
  // Phase 5: slots (public, never cached). Mounted before the cached public shop routes.
  v1.use('/shops', slotRoutes(createSlotsService({ db, ...(deps.now ? { now: deps.now } : {}) })));
  // Phase 4: public browsing. The same answer for every visitor.
  v1.use('/shops', publicShopRoutes());
  v1.use('/favourites', favouriteRoutes());
  // Phase 7: customer reviews. `POST /bookings/:id/review` is mounted before the Phase 5 bookings router.
  const reviews = reviewRouters({ events: deps.reviewEvents, now: deps.now });
  v1.use('/bookings', reviews.bookings);
  v1.use('/reviews', reviews.reviews);
  // Phase 5: customer bookings.
  v1.use(
    '/bookings',
    bookingRoutes({
      ...(deps.bookingEvents ? { events: deps.bookingEvents } : {}),
      ...(deps.now ? { now: deps.now } : {}),
    }),
  );
  v1.use(
    '/auth',
    authRoutes({
      emailSender: deps.emailSender ?? envEmailSender(),
      ...(deps.deliverResetLink ? { deliverResetLink: deps.deliverResetLink } : {}),
      ...(deps.google !== undefined ? { google: deps.google } : {}),
    }),
  );

  // Phase 3: the barber's own shop. Every route needs a barber session (admins act from /admin).
  const barber = Router();
  barber.use(authenticate, authorize('barber'), noStore);
  // Phase 10: re-index the shop for the chatbot after profile, hours, services or staff changes.
  barber.use(reindexOnShopChange({ db, indexer: chat.indexer }));
  barber.use('/shop', shopRoutes());
  barber.use('/shop', photoRoutes({ imageStore }));
  barber.use(availabilityRoutes());
  barber.use('/services', servicesRoutes());
  barber.use('/staff', staffRoutes({ imageStore }));
  barber.use('/bookings', barberBookingRoutes({ events: deps.bookingEvents, now: deps.now }));
  barber.use('/dashboard', barberDashboardRoutes({ now: deps.now }));
  barber.use('/reviews', barberReviewRoutes({ events: deps.reviewEvents, now: deps.now }));
  v1.use('/barber', barber);
  // Phase 9: the admin panel. Every route needs an admin session.
  v1.use(
    '/admin',
    adminRoutes({ shopEvents: deps.shopEvents, now: deps.now, shopIndexer: chat.indexer, chat }),
  );
  // Phase 8: scheduled jobs (no user session; x-cron-secret).
  v1.use(
    '/jobs',
    jobRoutes({
      cronSecret: deps.cronSecret === undefined ? env.CRON_SECRET : (deps.cronSecret ?? undefined),
      email: deps.emailSender ?? envEmailSender(),
      appUrl: env.APP_URL,
      logger,
      shopIndexer: chat.indexer,
      chatEnabled: chat.llm.enabled,
      ...(deps.now ? { now: deps.now } : {}),
    }),
  );
  // Phase 10: the RAG chatbot (everyone) and the /help documents.
  v1.use('/chat', chatRoutes({ chat }));
  v1.use('/kb', kbPublicRoutes({ chat }));
  // Phase 8: the bell. Every logged-in role, own rows only.
  v1.use('/notifications', notificationRoutes());
  v1.use('/uploads', uploadRoutes({ imageStore }));
  v1.use('/geocode', geocodeRoutes({ geocoder: deps.geocoder ?? envGeocoder() }));

  app.use('/api/v1', v1);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
