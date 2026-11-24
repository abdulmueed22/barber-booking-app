import type { IdParams, ListNotificationsQuery } from '@barber/shared';
import type { RequestHandler } from 'express';
import type { NotificationService } from './service';

/** Every route runs after `authenticate`, so `req.user` is set. */
export function createNotificationController(service: NotificationService) {
  const list: RequestHandler = async (req, res) => {
    res.json(await service.list(req.user!.id, req.validated!.query as ListNotificationsQuery));
  };
  const markRead: RequestHandler = async (req, res) => {
    const { id } = req.validated!.params as IdParams;
    res.json(await service.markRead(req.user!.id, id));
  };
  const markAllRead: RequestHandler = async (req, res) => {
    res.json(await service.markAllRead(req.user!.id));
  };
  return { list, markRead, markAllRead };
}
