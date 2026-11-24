import type {
  ListNotificationsQuery,
  Notification,
  NotificationList,
  NotificationType,
  ReadAllResponse,
} from '@barber/shared';
import type { Db } from '../../db/client';
import { AppError } from '../../lib/errors';
import * as repo from './repository';

const notificationNotFound = () =>
  new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found');
const notOwner = () => new AppError(403, 'NOT_OWNER', 'This notification belongs to another user');

export function toNotification(row: repo.NotificationRow): Notification {
  return {
    id: row.id,
    type: row.type as NotificationType,
    title: row.title,
    body: row.body,
    link: row.link,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

/** Task 8.3. Every role may use these, for their own rows only (ownership checked here, ARCHITECTURE §6). */
export function createNotificationService({ db }: { db: Db }) {
  async function list(userId: string, query: ListNotificationsQuery): Promise<NotificationList> {
    const { rows, total, unreadCount } = await repo.listForUser(db, userId, {
      unreadOnly: query.unread === '1',
      page: query.page,
      limit: query.limit,
    });
    return {
      data: rows.map(toNotification),
      meta: { page: query.page, limit: query.limit, total, unreadCount },
    };
  }

  async function markRead(userId: string, id: string): Promise<Notification> {
    const row = await repo.findNotification(db, id);
    if (!row) throw notificationNotFound();
    if (row.userId !== userId) throw notOwner();
    const updated = await repo.markRead(db, id);
    if (!updated) throw notificationNotFound();
    return toNotification(updated);
  }

  async function markAllRead(userId: string): Promise<ReadAllResponse> {
    return { updated: await repo.markAllRead(db, userId) };
  }

  return { list, markRead, markAllRead };
}

export type NotificationService = ReturnType<typeof createNotificationService>;
