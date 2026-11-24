import { idParamsSchema, listNotificationsQuerySchema } from '@barber/shared';
import { Router } from 'express';
import { db } from '../../db/client';
import { authenticate, authorize } from '../../middleware/auth';
import { noStore } from '../../middleware/noStore';
import { validate } from '../../middleware/validate';
import { createNotificationController } from './controller';
import { createNotificationService } from './service';

/** Mounted at /api/v1/notifications (task 8.3). Any logged-in role; rows are scoped to the caller. */
export function notificationRoutes(): Router {
  const router = Router();
  const controller = createNotificationController(createNotificationService({ db }));
  router.use(authenticate, authorize('customer', 'barber', 'admin'), noStore);
  router.get('/', validate({ query: listNotificationsQuerySchema }), controller.list);
  router.post('/read-all', controller.markAllRead);
  router.patch('/:id/read', validate({ params: idParamsSchema }), controller.markRead);
  return router;
}
