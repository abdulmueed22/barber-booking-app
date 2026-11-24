import { adminStatsQuerySchema, type StatsRange } from '@barber/shared';
import { Router, type RequestHandler } from 'express';
import { db } from '../../../db/client';
import { validate } from '../../../middleware/validate';
import { createStatsService } from './service';

/** Mounted at /api/v1/admin/stats (task 9.5). */
export function adminStatsRoutes({ now }: { now?: (() => Date) | undefined }): Router {
  const service = createStatsService({ db, ...(now ? { now } : {}) });
  const get: RequestHandler = async (req, res) => {
    const { range } = req.validated!.query as { range: StatsRange };
    res.json(await service.stats(range));
  };
  const router = Router();
  router.get('/', validate({ query: adminStatsQuerySchema }), get);
  return router;
}
