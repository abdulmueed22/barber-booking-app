import type { PaginationQuery } from '@barber/shared';
import type { RequestHandler } from 'express';
import type { FavouriteService } from './service';

/** Every route runs after `authenticate` + `authorize('customer')`, so `req.user` is set. */
export function createFavouriteController(service: FavouriteService) {
  const list: RequestHandler = async (req, res) => {
    res.json(await service.list(req.user!.id, req.validated!.query as PaginationQuery));
  };
  const ids: RequestHandler = async (req, res) => {
    res.json(await service.ids(req.user!.id));
  };
  const add: RequestHandler = async (req, res) => {
    const { shopId } = req.validated!.params as { shopId: string };
    await service.add(req.user!.id, shopId);
    res.status(204).end();
  };
  const remove: RequestHandler = async (req, res) => {
    const { shopId } = req.validated!.params as { shopId: string };
    await service.remove(req.user!.id, shopId);
    res.status(204).end();
  };
  return { list, ids, add, remove };
}
