import {
  bookingIdParamsSchema,
  cancelBookingSchema,
  createBookingSchema,
  myBookingsQuerySchema,
  rescheduleBookingSchema,
  rescheduleSlotsQuerySchema,
} from '@barber/shared';
import { Router } from 'express';
import { db } from '../../db/client';
import { authenticate, authorize } from '../../middleware/auth';
import { noStore } from '../../middleware/noStore';
import { createRateLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import { createBookingController } from './controller';
import type { BookingEvents } from './events';
import { createBookingService } from './service';

/** Create, cancel and reschedule share one limit per user (spec 5 §6 Q4). */
export const BOOKING_CHANGE_RATE_LIMIT = 20;

type Options = { events?: BookingEvents; now?: () => Date };

/** Mounted at /api/v1/bookings. Customers only: barbers and admins get 403 (they act from /barber and /admin). */
export function bookingRoutes({ events, now }: Options = {}): Router {
  const router = Router();
  const controller = createBookingController(
    createBookingService({ db, ...(events ? { events } : {}), ...(now ? { now } : {}) }),
  );
  const changeLimiter = createRateLimiter({
    windowMs: 60_000,
    limit: BOOKING_CHANGE_RATE_LIMIT,
    byUser: true,
    message: 'Too many booking changes. Try again in a minute.',
  });
  router.use(authenticate, authorize('customer'), noStore);
  const byId = { params: bookingIdParamsSchema };
  router.post('/', changeLimiter, validate({ body: createBookingSchema }), controller.create);
  // `/me` before `/:id`.
  router.get('/me', validate({ query: myBookingsQuerySchema }), controller.listMine);
  router.get('/:id', validate(byId), controller.get);
  router.get(
    '/:id/slots',
    validate({ ...byId, query: rescheduleSlotsQuerySchema }),
    controller.rescheduleSlots,
  );
  router.post(
    '/:id/cancel',
    changeLimiter,
    validate({ ...byId, body: cancelBookingSchema }),
    controller.cancel,
  );
  router.patch(
    '/:id',
    changeLimiter,
    validate({ ...byId, body: rescheduleBookingSchema }),
    controller.reschedule,
  );
  return router;
}
