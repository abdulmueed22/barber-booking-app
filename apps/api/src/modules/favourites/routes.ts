import { favouriteParamsSchema, MAX_PAGE_LIMIT } from '@barber/shared';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/client';
import { authenticate, authorize } from '../../middleware/auth';
import { noStore } from '../../middleware/noStore';
import { validate } from '../../middleware/validate';
import { createFavouriteController } from './controller';
import { createFavouriteService } from './service';

const listQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(12),
  })
  .strict();

/** Mounted at /api/v1/favourites. Customers only (barber and admin get 403). */
export function favouriteRoutes(): Router {
  const router = Router();
  const controller = createFavouriteController(createFavouriteService({ db }));
  router.use(authenticate, authorize('customer'), noStore);
  router.get('/', validate({ query: listQuerySchema }), controller.list);
  router.get('/ids', controller.ids);
  router.post('/:shopId', validate({ params: favouriteParamsSchema }), controller.add);
  router.delete('/:shopId', validate({ params: favouriteParamsSchema }), controller.remove);
  return router;
}
