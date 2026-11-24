import { Router, type RequestHandler } from 'express';
import { db } from '../../db/client';
import { listActiveCities } from './repository';

/**
 * Mounted at /api/v1/cities (task 9.7). Public: the active cities, used as suggestions in the barber's address
 * form. Rarely changed, so browsers may cache it for 5 minutes.
 */
export function cityRoutes(): Router {
  const list: RequestHandler = async (_req, res) => {
    res.set('Cache-Control', 'public, max-age=300');
    res.json({ data: await listActiveCities(db) });
  };
  const router = Router();
  router.get('/', list);
  return router;
}
