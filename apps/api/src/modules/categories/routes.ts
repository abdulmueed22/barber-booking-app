import { Router } from 'express';
import { db } from '../../db/client';
import { createCategoryController } from './controller';

/** Mounted at /api/v1/categories. Public. */
export function categoryRoutes(): Router {
  const router = Router();
  router.get('/', createCategoryController({ db }).list);
  return router;
}
