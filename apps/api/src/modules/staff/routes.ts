import { createStaffSchema, idParamsSchema, updateStaffSchema } from '@barber/shared';
import { Router } from 'express';
import { db } from '../../db/client';
import type { ImageStore } from '../../lib/cloudinary';
import { logger } from '../../lib/logger';
import { validate } from '../../middleware/validate';
import { createStaffController } from './controller';
import { createStaffService } from './service';

/** Mounted at /api/v1/barber/staff, behind the barber guard. */
export function staffRoutes({ imageStore }: { imageStore: ImageStore }): Router {
  const router = Router();
  const controller = createStaffController(createStaffService({ db, imageStore, logger }));
  router.get('/', controller.list);
  router.post('/', validate({ body: createStaffSchema }), controller.create);
  router.patch(
    '/:id',
    validate({ params: idParamsSchema, body: updateStaffSchema }),
    controller.update,
  );
  router.delete('/:id', validate({ params: idParamsSchema }), controller.remove);
  return router;
}
