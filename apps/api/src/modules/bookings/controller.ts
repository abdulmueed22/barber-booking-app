import type { CreateBookingBody } from '@barber/shared';
import type { RequestHandler } from 'express';
import type { BookingService } from './service';

export function createBookingController(service: BookingService) {
  const create: RequestHandler = async (req, res) => {
    res.status(201).json(await service.create(req.user!.id, req.body as CreateBookingBody));
  };
  const get: RequestHandler = async (req, res) => {
    const { id } = req.validated!.params as { id: string };
    res.json(await service.get(req.user!.id, id));
  };
  return { create, get };
}
