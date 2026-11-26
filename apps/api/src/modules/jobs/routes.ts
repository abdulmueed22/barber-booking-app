import { Router } from 'express';
import type { Logger } from 'pino';
import { db } from '../../db/client';
import type { EmailSender } from '../../lib/email';
import { cronSecret } from '../../middleware/cronSecret';
import { noStore } from '../../middleware/noStore';
import { createRateLimiter } from '../../middleware/rateLimit';
import type { ShopIndexer } from '../chat/shop-indexer';
import { createJobsController } from './controller';
import { createReminderService } from './reminders-service';

export type JobRoutesDeps = {
  /** `CRON_SECRET`; undefined answers 503 JOBS_DISABLED. */
  cronSecret: string | undefined;
  email: EmailSender;
  appUrl: string;
  logger: Logger;
  now?: () => Date;
  /** Phase 10: `POST /reindex-shops`. `chatEnabled: false` answers 503 CHAT_DISABLED. */
  shopIndexer: ShopIndexer;
  chatEnabled: boolean;
};

/** Mounted at /api/v1/jobs (task 8.4). Called by GitHub Actions (`cron.yml`), never by a browser. */
export function jobRoutes(deps: JobRoutesDeps): Router {
  const router = Router();
  const controller = createJobsController(
    { indexer: deps.shopIndexer, chatEnabled: deps.chatEnabled },
    createReminderService({
      db,
      email: deps.email,
      appUrl: deps.appUrl,
      logger: deps.logger,
      ...(deps.now ? { now: deps.now } : {}),
    }),
  );
  // 10/min per IP, before the secret check, so guessing is slow too.
  const limiter = createRateLimiter({ windowMs: 60_000, limit: 10 });
  router.use(noStore, limiter, cronSecret(deps.cronSecret));
  router.post('/reminders', controller.runReminders);
  router.post('/reindex-shops', controller.reindexShops);
  return router;
}
