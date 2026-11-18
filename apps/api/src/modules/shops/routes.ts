import { createShopSchema, updateShopSchema } from '@barber/shared';
import { Router } from 'express';
import { db } from '../../db/client';
import { validate } from '../../middleware/validate';
import { createShopController } from './controller';
import { createShopService } from './service';

/** Mounted at /api/v1/barber/shop, behind the barber guard. */
export function shopRoutes(): Router {
  const router = Router();
  const controller = createShopController(createShopService({ db }));
  router.post('/', validate({ body: createShopSchema }), controller.create);
  router.get('/', controller.getMine);
  router.patch('/', validate({ body: updateShopSchema }), controller.update);
  router.post('/submit', controller.submit);
  return router;
}
