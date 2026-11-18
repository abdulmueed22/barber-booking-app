import { idParamsSchema, reorderSchema, savedImageSchema } from '@barber/shared';
import { Router } from 'express';
import { db } from '../../db/client';
import type { ImageStore } from '../../lib/cloudinary';
import { logger } from '../../lib/logger';
import { validate } from '../../middleware/validate';
import { createPhotoController } from './controller';
import { createPhotoService } from './service';

/** Mounted at /api/v1/barber/shop, behind the barber guard: logo, cover and gallery photos. */
export function photoRoutes({ imageStore }: { imageStore: ImageStore }): Router {
  const router = Router();
  const controller = createPhotoController(createPhotoService({ db, imageStore, logger }));
  const saved = validate({ body: savedImageSchema });
  router.put('/logo', saved, controller.setBrand('logo'));
  router.delete('/logo', controller.removeBrand('logo'));
  router.put('/cover', saved, controller.setBrand('cover'));
  router.delete('/cover', controller.removeBrand('cover'));
  router.post('/photos', saved, controller.addPhoto);
  // Before /photos/:id, so "order" is never read as an id.
  router.put('/photos/order', validate({ body: reorderSchema }), controller.reorder);
  router.delete('/photos/:id', validate({ params: idParamsSchema }), controller.deletePhoto);
  return router;
}
