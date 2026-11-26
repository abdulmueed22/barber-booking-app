import type { RequestHandler } from 'express';
import type { Db } from '../../db/client';
import { logger } from '../../lib/logger';
import { touchShopOfOwner } from './repository';
import type { ShopIndexer } from './shop-indexer';

/**
 * Barber routes whose writes change the chatbot's shop document (task 10.3): the profile, weekly hours, services and
 * staff. Photos, time off and bookings are not in the document.
 */
const DOCUMENT_ROUTES = /^\/(shop|shop\/hours|services(\/.*)?|staff(\/.*)?)$/;
const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Mounted once on the barber router. After a successful write to a document route (the service's transaction has
 * committed by then), it marks the shop changed and queues re-indexing. One hook instead of a call in every service;
 * the cron job (`updated_at > indexed_at`) is the safety net if this ever misses.
 */
export function reindexOnShopChange({
  db,
  indexer,
}: {
  db: Db;
  indexer: ShopIndexer;
}): RequestHandler {
  return (req, res, next) => {
    const path = req.path.replace(/\/+$/, '');
    if (WRITE_METHODS.has(req.method) && DOCUMENT_ROUTES.test(path) && path !== '/shop/submit') {
      res.on('finish', () => {
        const ownerId = req.user?.id;
        if (res.statusCode >= 300 || !ownerId) return;
        touchShopOfOwner(db, ownerId).then(
          (shopId) => {
            if (shopId) indexer.schedule(shopId);
          },
          (error: unknown) => {
            logger.warn(
              { err: error instanceof Error ? error.name : typeof error },
              'shop_touch_failed',
            );
          },
        );
      });
    }
    next();
  };
}
