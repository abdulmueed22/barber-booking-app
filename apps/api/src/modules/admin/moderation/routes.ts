import {
  adminIdParamsSchema,
  adminPhotoListQuerySchema,
  adminReviewListQuerySchema,
  moderatePhotoSchema,
  moderateReviewSchema,
} from '@barber/shared';
import { Router } from 'express';
import { db } from '../../../db/client';
import { validate } from '../../../middleware/validate';
import { createModerationController } from './controller';
import { createModerationService } from './service';

/** Mounted at /api/v1/admin (task 9.4): `/reviews` and `/photos`. */
export function moderationRoutes(): Router {
  const controller = createModerationController(createModerationService({ db }));
  const router = Router();
  router.get('/reviews', validate({ query: adminReviewListQuerySchema }), controller.listReviews);
  router.patch(
    '/reviews/:id',
    validate({ params: adminIdParamsSchema, body: moderateReviewSchema }),
    controller.moderateReview,
  );
  router.get('/photos', validate({ query: adminPhotoListQuerySchema }), controller.listPhotos);
  router.patch(
    '/photos/:id',
    validate({ params: adminIdParamsSchema, body: moderatePhotoSchema }),
    controller.moderatePhoto,
  );
  return router;
}
