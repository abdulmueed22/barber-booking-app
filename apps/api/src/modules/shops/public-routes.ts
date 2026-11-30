import {
  MAX_PAGE_LIMIT,
  shopIdParamsSchema,
  shopSearchQuerySchema,
  shopSlugParamsSchema,
} from '@barber/shared';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { db } from '../../db/client';
import { notFound } from '../../lib/errors';
import { validate } from '../../middleware/validate';
import { createPublicShopController } from './public-controller';
import { createPublicShopService, type PublicShopService } from './public-service';

const reviewsQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(10),
  })
  .strict();

/** A malformed slug or id is just a page that does not exist: 404, not 400 (spec 4.2). */
export function paramsOr404(schema: z.ZodType): RequestHandler {
  return (req, _res, next) => {
    next(schema.safeParse(req.params).success ? undefined : notFound('Shop not found'));
  };
}

/** Mounted at /api/v1/shops. Public: no authentication, no role check, no rate limit (spec 4 §6 Q9). */
export function publicShopRoutes(
  service: PublicShopService = createPublicShopService({ db }),
): Router {
  const router = Router();
  const controller = createPublicShopController(service);
  router.get('/', validate({ query: shopSearchQuerySchema }), controller.search);
  router.get('/cities', controller.cities);
  // Before '/:slug', which would otherwise take "sitemap" as a slug.
  router.get('/sitemap', controller.sitemap);
  router.get(
    '/:id/reviews',
    paramsOr404(shopIdParamsSchema),
    validate({ params: shopIdParamsSchema, query: reviewsQuerySchema }),
    controller.reviews,
  );
  router.get(
    '/:slug',
    paramsOr404(shopSlugParamsSchema),
    validate({ params: shopSlugParamsSchema }),
    controller.profile,
  );
  return router;
}
