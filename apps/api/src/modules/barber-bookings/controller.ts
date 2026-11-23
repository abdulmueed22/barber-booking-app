import type {
  BarberBookingAction,
  BarberBookingsQuery,
  BarberCalendarQuery,
  BarberCancelBody,
} from '@barber/shared';
import type { Request, RequestHandler } from 'express';
import type { BarberBookingService } from './service';

const idOf = (req: Request) => (req.validated!.params as { id: string }).id;

export function createBarberBookingController(service: BarberBookingService) {
  const list: RequestHandler = async (req, res) => {
    res.json(await service.list(req.user!.id, req.validated!.query as BarberBookingsQuery));
  };
  const calendar: RequestHandler = async (req, res) => {
    res.json(await service.calendar(req.user!.id, req.validated!.query as BarberCalendarQuery));
  };
  const get: RequestHandler = async (req, res) => {
    res.json(await service.get(req.user!.id, idOf(req)));
  };
  const action =
    (name: BarberBookingAction): RequestHandler =>
    async (req, res) => {
      const body = name === 'cancel' ? (req.body as BarberCancelBody) : undefined;
      res.json(await service.changeStatus(req.user!.id, idOf(req), name, body));
    };
  return { list, calendar, get, action };
}
