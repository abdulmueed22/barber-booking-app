import { geocodeQuerySchema } from '@barber/shared';
import { Router } from 'express';
import type { Geocoder } from '../../lib/geocode';
import { authenticate, authorize } from '../../middleware/auth';
import { noStore } from '../../middleware/noStore';
import { createRateLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import { createGeocodeController } from './controller';

/**
 * Mounted at /api/v1/geocode. A barber-only proxy, so the browser never calls Nominatim
 * and every call goes through the shared 1 request per second queue.
 */
export function geocodeRoutes({ geocoder }: { geocoder: Geocoder }): Router {
  const router = Router();
  const limiter = createRateLimiter({
    windowMs: 60_000,
    limit: 20,
    message: 'Too many map searches. Try again in a minute.',
    byUser: true,
  });

  const controller = createGeocodeController(geocoder);

  router.get(
    '/',
    authenticate,
    authorize('barber'),
    noStore,
    limiter,
    validate({ query: geocodeQuerySchema }),
    controller.search,
  );
  return router;
}
