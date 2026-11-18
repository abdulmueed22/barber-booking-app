import {
  createServiceSchema,
  idParamsSchema,
  reorderSchema,
  updateServiceSchema,
} from '@barber/shared';
import { Router } from 'express';
import { db } from '../../db/client';
import { validate } from '../../middleware/validate';
import { createServicesController } from './controller';
import { createServicesService } from './service';

/** Mounted at /api/v1/barber/services, behind the barber guard. */
export function servicesRoutes(): Router {
  const router = Router();
  const controller = createServicesController(createServicesService({ db }));
  router.get('/', controller.list);
  router.post('/', validate({ body: createServiceSchema }), controller.create);
  // Before /:id, so "order" is never read as an id.
  router.put('/order', validate({ body: reorderSchema }), controller.reorder);
  router.patch(
    '/:id',
    validate({ params: idParamsSchema, body: updateServiceSchema }),
    controller.update,
  );
  router.delete('/:id', validate({ params: idParamsSchema }), controller.remove);
  return router;
}
