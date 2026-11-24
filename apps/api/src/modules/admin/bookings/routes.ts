import { adminBookingListQuerySchema, type AdminBookingListQuery } from '@barber/shared';
import { Router, type RequestHandler } from 'express';
import { db } from '../../../db/client';
import { validate } from '../../../middleware/validate';
import { createAdminBookingService } from './service';

/** Mounted at /api/v1/admin/bookings (task 9.6). Read-only: no admin booking actions in v1. */
export function adminBookingRoutes(): Router {
  const service = createAdminBookingService({ db });
  // Controller: reads the request, calls the service, sends the response.
  const list: RequestHandler = async (req, res) => {
    res.json(await service.list(req.validated!.query as AdminBookingListQuery));
  };
  const router = Router();
  router.get('/', validate({ query: adminBookingListQuerySchema }), list);
  return router;
}
