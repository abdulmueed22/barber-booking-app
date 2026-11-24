import { adminLogListQuerySchema, type AdminLogListQuery } from '@barber/shared';
import { Router, type RequestHandler } from 'express';
import { db } from '../../../db/client';
import { validate } from '../../../middleware/validate';
import { createAdminLogService } from './service';

/** Mounted at /api/v1/admin/logs (task 9.8). */
export function adminLogRoutes(): Router {
  const service = createAdminLogService({ db });
  // Controller: reads the request, calls the service, sends the response.
  const list: RequestHandler = async (req, res) => {
    res.json(await service.list(req.validated!.query as AdminLogListQuery));
  };
  const router = Router();
  router.get('/', validate({ query: adminLogListQuerySchema }), list);
  return router;
}
