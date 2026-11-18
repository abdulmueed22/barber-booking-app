import { shopIdParamsSchema, slotsQuerySchema } from '@barber/shared';
import { Router } from 'express';
import { db } from '../../db/client';
import { createRateLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import { paramsOr404 } from '../shops/public-routes';
import { createSlotsController } from './slots-controller';
import { createSlotsService, type SlotsService } from './slots-service';

export const SLOTS_RATE_LIMIT = 120;

/**
 * Mounted at /api/v1/shops before the public shop routes. Public: guests, customers, barbers and admins all
 * get the same answer. Called from the browser, so it has a per-IP limit (spec 5.2).
 */
export function slotRoutes(service: SlotsService = createSlotsService({ db })): Router {
  const router = Router();
  const controller = createSlotsController(service);
  const limiter = createRateLimiter({
    windowMs: 60_000,
    limit: SLOTS_RATE_LIMIT,
    message: 'Too many slot requests. Try again in a minute.',
  });
  router.get(
    '/:id/slots',
    limiter,
    paramsOr404(shopIdParamsSchema),
    validate({ params: shopIdParamsSchema, query: slotsQuerySchema }),
    controller.list,
  );
  return router;
}
