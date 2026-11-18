import type { CreateTimeOffBody, IdParams, PutShopHoursBody, TimeOffQuery } from '@barber/shared';
import type { RequestHandler } from 'express';
import type { AvailabilityService } from './service';

/** Runs behind the barber guard, so `req.user` is set. */
export function createAvailabilityController(service: AvailabilityService) {
  const getHours: RequestHandler = async (req, res) => {
    res.json({ hours: await service.getHours(req.user!.id) });
  };
  const putHours: RequestHandler = async (req, res) => {
    res.json({ hours: await service.putHours(req.user!.id, req.body as PutShopHoursBody) });
  };
  const listTimeOff: RequestHandler = async (req, res) => {
    const query = req.validated!.query as TimeOffQuery;
    res.json({ data: await service.listTimeOff(req.user!.id, query) });
  };
  const createTimeOff: RequestHandler = async (req, res) => {
    res.status(201).json(await service.createTimeOff(req.user!.id, req.body as CreateTimeOffBody));
  };
  const deleteTimeOff: RequestHandler = async (req, res) => {
    const { id } = req.validated!.params as IdParams;
    await service.deleteTimeOff(req.user!.id, id);
    res.status(204).end();
  };
  return { getHours, putHours, listTimeOff, createTimeOff, deleteTimeOff };
}
