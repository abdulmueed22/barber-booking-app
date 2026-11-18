import {
  createTimeOffSchema,
  idParamsSchema,
  putShopHoursSchema,
  timeOffQuerySchema,
} from '@barber/shared';
import { Router } from 'express';
import { db } from '../../db/client';
import { validate } from '../../middleware/validate';
import { createAvailabilityController } from './controller';
import { createAvailabilityService } from './service';

/** Mounted on the barber router: /shop/hours and /time-off. */
export function availabilityRoutes(): Router {
  const router = Router();
  const controller = createAvailabilityController(createAvailabilityService({ db }));
  router.get('/shop/hours', controller.getHours);
  router.put('/shop/hours', validate({ body: putShopHoursSchema }), controller.putHours);
  router.get('/time-off', validate({ query: timeOffQuerySchema }), controller.listTimeOff);
  router.post('/time-off', validate({ body: createTimeOffSchema }), controller.createTimeOff);
  router.delete('/time-off/:id', validate({ params: idParamsSchema }), controller.deleteTimeOff);
  return router;
}
