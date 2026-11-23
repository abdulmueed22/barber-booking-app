import {
  BARBER_ACTIONS_RATE_LIMIT,
  barberBookingsQuerySchema,
  barberCalendarQuerySchema,
  barberCancelSchema,
  bookingIdParamsSchema,
  createWalkInSchema,
} from '@barber/shared';
import { Router } from 'express';
import { db } from '../../db/client';
import { createRateLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import type { BookingEvents } from '../bookings/events';
import { createBarberBookingController } from './controller';
import { createBarberBookingService } from './service';

type Options = { events?: BookingEvents | undefined; now?: (() => Date) | undefined };

/**
 * Mounted on the barber router at /bookings, which already runs `authenticate, authorize('barber'), noStore`.
 * Static paths (`/calendar`, `/walk-in`) come before `/:id`.
 */
export function barberBookingRoutes({ events, now }: Options = {}): Router {
  const router = Router();
  const controller = createBarberBookingController(
    createBarberBookingService({ db, ...(events ? { events } : {}), ...(now ? { now } : {}) }),
  );
  const actionLimiter = createRateLimiter({
    windowMs: 60_000,
    limit: BARBER_ACTIONS_RATE_LIMIT,
    byUser: true,
    message: 'Too many booking changes. Try again in a minute.',
  });
  const params = validate({ params: bookingIdParamsSchema });

  router.get('/', validate({ query: barberBookingsQuerySchema }), controller.list);
  router.get('/calendar', validate({ query: barberCalendarQuerySchema }), controller.calendar);
  router.post(
    '/walk-in',
    actionLimiter,
    validate({ body: createWalkInSchema }),
    controller.createWalkIn,
  );
  router.get('/:id', params, controller.get);
  router.post('/:id/confirm', actionLimiter, params, controller.action('confirm'));
  router.post('/:id/complete', actionLimiter, params, controller.action('complete'));
  router.post('/:id/no-show', actionLimiter, params, controller.action('no_show'));
  router.post(
    '/:id/cancel',
    actionLimiter,
    validate({ params: bookingIdParamsSchema, body: barberCancelSchema }),
    controller.action('cancel'),
  );
  return router;
}
