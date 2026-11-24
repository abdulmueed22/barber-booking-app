import { z } from 'zod';
import { MAX_PAGE_LIMIT } from '../schemas/pagination';

/** In-app notification types (task 8.3). `notifications.type` is varchar(50), validated by this list in code. */
export const NOTIFICATION_TYPES = [
  'booking_created',
  'booking_confirmed',
  'booking_rescheduled',
  'booking_cancelled',
  'review_created',
  'review_replied',
  'shop_approved',
  'shop_rejected',
  // Phase 9 (task 9.2)
  'shop_suspended',
  'shop_reactivated',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** One bell item. `link` is a relative app path. */
export type Notification = {
  id: string;
  type: NotificationType;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
};

/** `GET /notifications`: `unreadCount` is the caller's total unread, whatever the filter. */
export type NotificationList = {
  data: Notification[];
  meta: { page: number; limit: number; total: number; unreadCount: number };
};

export const listNotificationsQuerySchema = z
  .object({
    unread: z.literal('1').optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(10),
  })
  .strict();
export type ListNotificationsQuery = z.output<typeof listNotificationsQuerySchema>;

export type ReadAllResponse = { updated: number };
