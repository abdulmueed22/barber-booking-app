import { Router } from 'express';
import { authenticate, authorize } from '../../middleware/auth';
import { noStore } from '../../middleware/noStore';
import type { ShopEvents } from '../shops/events';
import { adminBookingRoutes } from './bookings/routes';
import { catalogRoutes } from './catalog/routes';
import { adminLogRoutes } from './logs/routes';
import { moderationRoutes } from './moderation/routes';
import { adminShopRoutes } from './shops/routes';
import { adminStatsRoutes } from './stats/routes';
import { adminUserRoutes } from './users/routes';

export type AdminDeps = {
  /** Shop status side effects (Phase 8 notifier). Default is a no-op. */
  shopEvents?: ShopEvents | undefined;
  /** Clock for stats and date filters. Tests pin it. */
  now?: (() => Date) | undefined;
};

/**
 * Mounted at /api/v1/admin (Phase 9). One middleware chain for every route: a session (401), the admin role
 * (403 FORBIDDEN for customers and barbers) and `Cache-Control: no-store`.
 */
export function adminRoutes(deps: AdminDeps = {}): Router {
  const router = Router();
  router.use(authenticate, authorize('admin'), noStore);
  router.use('/shops', adminShopRoutes({ events: deps.shopEvents }));
  router.use('/users', adminUserRoutes());
  router.use(moderationRoutes());
  router.use('/stats', adminStatsRoutes({ now: deps.now }));
  router.use(catalogRoutes());
  router.use('/bookings', adminBookingRoutes());
  router.use('/logs', adminLogRoutes());
  return router;
}
