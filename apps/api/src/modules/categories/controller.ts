import type { RequestHandler } from 'express';
import type { Db } from '../../db/client';
import { listActiveCategories } from './repository';

export function createCategoryController({ db }: { db: Db }) {
  /** Public and rarely changed, so browsers may cache it for 5 minutes. */
  const list: RequestHandler = async (_req, res) => {
    res.set('Cache-Control', 'public, max-age=300');
    res.json({ data: await listActiveCategories(db) });
  };
  return { list };
}
