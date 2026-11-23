import {
  barberReviewsQuerySchema,
  replySchema,
  REVIEW_REPLY_RATE_LIMIT,
  reviewIdParamsSchema,
} from '@barber/shared';
import { Router } from 'express';
import { db } from '../../db/client';
import { createRateLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import { createBarberReviewController } from './barber-controller';
import { createBarberReviewService } from './barber-service';
import type { ReviewEvents } from './events';

type Options = { events?: ReviewEvents | undefined; now?: (() => Date) | undefined };

/**
 * Mounted on the barber router at /reviews, which already runs `authenticate, authorize('barber'), noStore`.
 * The SRS path `POST /reviews/:id/reply` lives here so it shares the barber role gate (spec 7 shared contracts).
 */
export function barberReviewRoutes({ events, now }: Options = {}): Router {
  const router = Router();
  const controller = createBarberReviewController(
    createBarberReviewService({ db, ...(events ? { events } : {}), ...(now ? { now } : {}) }),
  );
  const replyLimiter = createRateLimiter({
    windowMs: 60_000,
    limit: REVIEW_REPLY_RATE_LIMIT,
    byUser: true,
    message: 'Too many replies. Try again in a minute.',
  });
  const reply = validate({ params: reviewIdParamsSchema, body: replySchema });

  router.get('/', validate({ query: barberReviewsQuerySchema }), controller.list);
  router.post('/:id/reply', replyLimiter, reply, controller.reply);
  router.patch('/:id/reply', replyLimiter, reply, controller.editReply);
  return router;
}
