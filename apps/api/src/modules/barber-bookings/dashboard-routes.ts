import { Router } from 'express';
import { db } from '../../db/client';
import { createBarberDashboardController } from './dashboard-controller';
import { createBarberDashboardService } from './dashboard-service';

/** Mounted on the barber router at /dashboard (`authenticate, authorize('barber'), noStore` already run). */
export function barberDashboardRoutes({ now }: { now?: (() => Date) | undefined } = {}): Router {
  const router = Router();
  const controller = createBarberDashboardController(
    createBarberDashboardService({ db, ...(now ? { now } : {}) }),
  );
  router.get('/', controller.get);
  return router;
}
