import { Router } from 'express';
import { authenticate, authorize } from '../../middleware/auth';
import { noStore } from '../../middleware/noStore';
import type { ChatRuntime } from '../chat/runtime';
import type { ShopIndexer } from '../chat/shop-indexer';
import { adminChatbotRoutes } from './chatbot/routes';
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
  /** Phase 10: index or remove a shop's chatbot chunks after status changes. Default is a no-op. */
  shopIndexer?: ShopIndexer | undefined;
  /** Phase 10: knowledge base and chat logs (/admin/chatbot). */
  chat?: ChatRuntime | undefined;
};

/**
 * Mounted at /api/v1/admin (Phase 9). One middleware chain for every route: a session (401), the admin role
 * (403 FORBIDDEN for customers and barbers) and `Cache-Control: no-store`.
 */
export function adminRoutes(deps: AdminDeps = {}): Router {
  const router = Router();
  router.use(authenticate, authorize('admin'), noStore);
  router.use('/shops', adminShopRoutes({ events: deps.shopEvents, indexer: deps.shopIndexer }));
  router.use('/users', adminUserRoutes({ indexer: deps.shopIndexer }));
  router.use(moderationRoutes());
  router.use('/stats', adminStatsRoutes({ now: deps.now }));
  router.use(catalogRoutes());
  router.use('/bookings', adminBookingRoutes());
  router.use('/logs', adminLogRoutes());
  if (deps.chat) router.use('/chatbot', adminChatbotRoutes({ chat: deps.chat, now: deps.now }));
  return router;
}
