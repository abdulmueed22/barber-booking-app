import {
  adminIdParamsSchema,
  createCategorySchema,
  createCitySchema,
  updateCategorySchema,
  updateCitySchema,
  type CreateCatalogBody,
  type UpdateCatalogBody,
} from '@barber/shared';
import { Router, type Request, type RequestHandler } from 'express';
import { db } from '../../../db/client';
import { validate } from '../../../middleware/validate';
import { createCatalogService } from './service';

const idOf = (req: Request) => (req.validated!.params as { id: string }).id;

/** Mounted at /api/v1/admin (task 9.7): `/categories` and `/cities`. No deletes. */
export function catalogRoutes(): Router {
  const service = createCatalogService({ db });

  const listCategories: RequestHandler = async (_req, res) => {
    res.json({ data: await service.listCategories() });
  };
  const createCategory: RequestHandler = async (req, res) => {
    res.status(201).json(await service.createCategory(req.user!.id, req.body as CreateCatalogBody));
  };
  const updateCategory: RequestHandler = async (req, res) => {
    res.json(await service.updateCategory(req.user!.id, idOf(req), req.body as UpdateCatalogBody));
  };
  const listCities: RequestHandler = async (_req, res) => {
    res.json({ data: await service.listCities() });
  };
  const createCity: RequestHandler = async (req, res) => {
    res.status(201).json(await service.createCity(req.user!.id, req.body as CreateCatalogBody));
  };
  const updateCity: RequestHandler = async (req, res) => {
    res.json(await service.updateCity(req.user!.id, idOf(req), req.body as UpdateCatalogBody));
  };

  const router = Router();
  router.get('/categories', listCategories);
  router.post('/categories', validate({ body: createCategorySchema }), createCategory);
  router.patch(
    '/categories/:id',
    validate({ params: adminIdParamsSchema, body: updateCategorySchema }),
    updateCategory,
  );
  router.get('/cities', listCities);
  router.post('/cities', validate({ body: createCitySchema }), createCity);
  router.patch(
    '/cities/:id',
    validate({ params: adminIdParamsSchema, body: updateCitySchema }),
    updateCity,
  );
  return router;
}
