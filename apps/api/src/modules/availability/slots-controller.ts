import type { SlotsQuery } from '@barber/shared';
import type { RequestHandler } from 'express';
import type { SlotsService } from './slots-service';

export function createSlotsController(service: SlotsService) {
  /** Slots change every minute, so they are never cached. */
  const list: RequestHandler = async (req, res) => {
    const { id } = req.validated!.params as { id: string };
    res
      .set('Cache-Control', 'no-store')
      .json(await service.getSlots(id, req.validated!.query as SlotsQuery));
  };
  return { list };
}
