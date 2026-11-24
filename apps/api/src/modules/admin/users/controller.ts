import type { AdminUserListQuery, UpdateUserStatusBody } from '@barber/shared';
import type { Request, RequestHandler } from 'express';
import type { AdminUserService } from './service';

const idOf = (req: Request) => (req.validated!.params as { id: string }).id;

export function createAdminUserController(service: AdminUserService) {
  const list: RequestHandler = async (req, res) => {
    res.json(await service.list(req.validated!.query as AdminUserListQuery));
  };
  const detail: RequestHandler = async (req, res) => {
    res.json(await service.detail(idOf(req)));
  };
  const setStatus: RequestHandler = async (req, res) => {
    res.json(await service.setStatus(req.user!.id, idOf(req), req.body as UpdateUserStatusBody));
  };
  return { list, detail, setStatus };
}
