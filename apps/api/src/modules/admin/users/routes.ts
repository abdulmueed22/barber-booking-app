import {
  adminIdParamsSchema,
  adminUserListQuerySchema,
  updateUserStatusSchema,
} from '@barber/shared';
import { Router } from 'express';
import { db } from '../../../db/client';
import { validate } from '../../../middleware/validate';
import { createAdminUserController } from './controller';
import { createAdminUserService } from './service';

/** Mounted at /api/v1/admin/users (task 9.3). */
export function adminUserRoutes(): Router {
  const controller = createAdminUserController(createAdminUserService({ db }));
  const router = Router();
  router.get('/', validate({ query: adminUserListQuerySchema }), controller.list);
  router.get('/:id', validate({ params: adminIdParamsSchema }), controller.detail);
  router.patch(
    '/:id',
    validate({ params: adminIdParamsSchema, body: updateUserStatusSchema }),
    controller.setStatus,
  );
  return router;
}
