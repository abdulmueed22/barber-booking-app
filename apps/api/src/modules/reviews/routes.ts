import {
  bookingIdParamsSchema,
  createReviewSchema,
  myReviewsQuerySchema,
  REVIEW_REPORT_RATE_LIMIT,
  REVIEW_WRITE_RATE_LIMIT,
  reportReviewSchema,
  reviewIdParamsSchema,
  updateReviewSchema,
} from '@barber/shared';
import { Router } from 'express';
import { db } from '../../db/client';
import { authenticate, authorize } from '../../middleware/auth';
import { noStore } from '../../middleware/noStore';
import { createRateLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import { createReportController, createReviewController } from './controller';
import type { ReviewEvents } from './events';
import { createReportService } from './report-service';
import { createReviewService } from './service';

type Options = { events?: ReviewEvents | undefined; now?: (() => Date) | undefined };

/**
 * The customer-side review routers. They share one service and one write limiter (create and edit count
 * together, spec 7.1), so they are built together.
 * - `bookings`: mounted at /api/v1/bookings before the Phase 5 router; holds only `POST /:id/review`
 * - `reviews`: mounted at /api/v1/reviews; customer list and edit, and the report route for any logged-in role
 */
export function reviewRouters({ events, now }: Options = {}): {
  bookings: Router;
  reviews: Router;
} {
  const controller = createReviewController(
    createReviewService({ db, ...(events ? { events } : {}), ...(now ? { now } : {}) }),
  );
  const writeLimiter = createRateLimiter({
    windowMs: 60_000,
    limit: REVIEW_WRITE_RATE_LIMIT,
    byUser: true,
    message: 'Too many review changes. Try again in a minute.',
  });

  const bookings = Router();
  bookings.post(
    '/:id/review',
    authenticate,
    authorize('customer'),
    noStore,
    writeLimiter,
    validate({ params: bookingIdParamsSchema, body: createReviewSchema }),
    controller.create,
  );

  const reviews = Router();
  const customerOnly = [authenticate, authorize('customer'), noStore];
  // `/me` before `/:id`.
  reviews.get(
    '/me',
    ...customerOnly,
    validate({ query: myReviewsQuerySchema }),
    controller.listMine,
  );
  reviews.patch(
    '/:id',
    ...customerOnly,
    writeLimiter,
    validate({ params: reviewIdParamsSchema, body: updateReviewSchema }),
    controller.update,
  );

  // Any logged-in role may report (FR-REV-04); the service refuses one's own review.
  const report = createReportController(createReportService({ db }));
  const reportLimiter = createRateLimiter({
    windowMs: 60_000,
    limit: REVIEW_REPORT_RATE_LIMIT,
    byUser: true,
    message: 'Too many reports. Try again in a minute.',
  });
  reviews.post(
    '/:id/report',
    authenticate,
    authorize('customer', 'barber', 'admin'),
    noStore,
    reportLimiter,
    validate({ params: reviewIdParamsSchema, body: reportReviewSchema }),
    report.report,
  );

  return { bookings, reviews };
}
