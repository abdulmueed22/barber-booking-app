import type { CreateShopBody, UpdateShopBody } from '@barber/shared';
import type { RequestHandler } from 'express';
import type { ShopService } from './service';

/** Every route runs after `authenticate` + `authorize('barber')`, so `req.user` is set. */
export function createShopController(service: ShopService) {
  const create: RequestHandler = async (req, res) => {
    res.status(201).json(await service.create(req.user!.id, req.body as CreateShopBody));
  };
  const getMine: RequestHandler = async (req, res) => {
    res.json(await service.getMine(req.user!.id));
  };
  const update: RequestHandler = async (req, res) => {
    res.json(await service.update(req.user!.id, req.body as UpdateShopBody));
  };
  const submit: RequestHandler = async (req, res) => {
    res.json(await service.submit(req.user!.id));
  };
  return { create, getMine, update, submit };
}
