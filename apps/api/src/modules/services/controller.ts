import type { CreateServiceBody, IdParams, ReorderBody, UpdateServiceBody } from '@barber/shared';
import type { RequestHandler } from 'express';
import type { ServicesService } from './service';

/** Runs behind the barber guard, so `req.user` is set. */
export function createServicesController(service: ServicesService) {
  const list: RequestHandler = async (req, res) => {
    res.json({ data: await service.list(req.user!.id) });
  };
  const create: RequestHandler = async (req, res) => {
    res.status(201).json(await service.create(req.user!.id, req.body as CreateServiceBody));
  };
  const update: RequestHandler = async (req, res) => {
    const { id } = req.validated!.params as IdParams;
    res.json(await service.update(req.user!.id, id, req.body as UpdateServiceBody));
  };
  const remove: RequestHandler = async (req, res) => {
    const { id } = req.validated!.params as IdParams;
    await service.remove(req.user!.id, id);
    res.status(204).end();
  };
  const reorder: RequestHandler = async (req, res) => {
    res.json({ data: await service.reorder(req.user!.id, req.body as ReorderBody) });
  };
  return { list, create, update, remove, reorder };
}
