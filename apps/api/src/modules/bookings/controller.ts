import type {
  CancelBookingBody,
  CreateBookingBody,
  MyBookingsQuery,
  RescheduleBookingBody,
  RescheduleSlotsQuery,
} from '@barber/shared';
import type { Request, RequestHandler } from 'express';
import type { BookingService } from './service';

const idOf = (req: Request) => (req.validated!.params as { id: string }).id;

export function createBookingController(service: BookingService) {
  const create: RequestHandler = async (req, res) => {
    res.status(201).json(await service.create(req.user!.id, req.body as CreateBookingBody));
  };
  const get: RequestHandler = async (req, res) => {
    res.json(await service.get(req.user!.id, idOf(req)));
  };
  const listMine: RequestHandler = async (req, res) => {
    res.json(await service.listMine(req.user!.id, req.validated!.query as MyBookingsQuery));
  };
  const cancel: RequestHandler = async (req, res) => {
    res.json(await service.cancel(req.user!.id, idOf(req), req.body as CancelBookingBody));
  };
  const reschedule: RequestHandler = async (req, res) => {
    res.json(await service.reschedule(req.user!.id, idOf(req), req.body as RescheduleBookingBody));
  };
  const rescheduleSlots: RequestHandler = async (req, res) => {
    const query = req.validated!.query as RescheduleSlotsQuery;
    res.json(await service.rescheduleSlots(req.user!.id, idOf(req), query));
  };
  return { create, get, listMine, cancel, reschedule, rescheduleSlots };
}
