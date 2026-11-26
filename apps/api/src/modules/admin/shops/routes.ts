import {
  adminIdParamsSchema,
  adminShopListQuerySchema,
  shopReasonBodySchema,
} from '@barber/shared';
import { Router } from 'express';
import { db } from '../../../db/client';
import { validate } from '../../../middleware/validate';
import type { ShopIndexer } from '../../chat/shop-indexer';
import type { ShopEvents } from '../../shops/events';
import { createAdminShopController } from './controller';
import { createAdminShopService } from './service';

/** Mounted at /api/v1/admin/shops (task 9.2). The admin router already checked the session and role. */
export function adminShopRoutes({
  events,
  indexer,
}: {
  events?: ShopEvents | undefined;
  indexer?: ShopIndexer | undefined;
}): Router {
  const controller = createAdminShopController(
    createAdminShopService({ db, ...(events ? { events } : {}), ...(indexer ? { indexer } : {}) }),
  );
  const params = validate({ params: adminIdParamsSchema });
  const router = Router();
  router.get('/', validate({ query: adminShopListQuerySchema }), controller.list);
  router.get('/:id', params, controller.detail);
  router.post('/:id/approve', params, controller.act('approve'));
  router.post(
    '/:id/reject',
    validate({ params: adminIdParamsSchema, body: shopReasonBodySchema }),
    controller.act('reject'),
  );
  router.post(
    '/:id/suspend',
    validate({ params: adminIdParamsSchema, body: shopReasonBodySchema }),
    controller.act('suspend'),
  );
  router.post('/:id/reactivate', params, controller.act('reactivate'));
  return router;
}
