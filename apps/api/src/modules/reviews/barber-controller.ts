import type { BarberReviewsQuery, ReplyBody } from '@barber/shared';
import type { Request, RequestHandler } from 'express';
import type { BarberReviewService } from './barber-service';

const idOf = (req: Request) => (req.validated!.params as { id: string }).id;

export function createBarberReviewController(service: BarberReviewService) {
  const list: RequestHandler = async (req, res) => {
    res.json(await service.list(req.user!.id, req.validated!.query as BarberReviewsQuery));
  };
  const reply: RequestHandler = async (req, res) => {
    res.status(201).json(await service.reply(req.user!.id, idOf(req), req.body as ReplyBody));
  };
  const editReply: RequestHandler = async (req, res) => {
    res.json(await service.editReply(req.user!.id, idOf(req), req.body as ReplyBody));
  };
  return { list, reply, editReply };
}
