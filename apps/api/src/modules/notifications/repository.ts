import type { NotificationType } from '@barber/shared';
import { and, count, desc, eq, isNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { DbOrTx } from '../../db/client';
import { bookings, notifications, reviews, shops, users } from '../../db/schema';

/** A person the notifier may contact. Inactive users get no email and no bell row. */
export type Party = { id: string; name: string; email: string; isActive: boolean };

export type BookingParties = {
  /** Null for walk-ins (which emit no events anyway). */
  customer: Party | null;
  /** The shop owner. */
  barber: Party;
  shop: { name: string; slug: string; timezone: string };
};

const customerUser = alias(users, 'customer_user');
const ownerUser = alias(users, 'owner_user');

/** Recipients of a booking event, loaded fresh by id after commit. Undefined when the booking is gone. */
export async function findBookingParties(
  db: DbOrTx,
  bookingId: string,
): Promise<BookingParties | undefined> {
  const [row] = await db
    .select({
      customerId: customerUser.id,
      customerName: customerUser.name,
      customerEmail: customerUser.email,
      customerActive: customerUser.isActive,
      barberId: ownerUser.id,
      barberName: ownerUser.name,
      barberEmail: ownerUser.email,
      barberActive: ownerUser.isActive,
      shopName: shops.name,
      shopSlug: shops.slug,
      shopTimezone: shops.timezone,
    })
    .from(bookings)
    .innerJoin(shops, eq(shops.id, bookings.shopId))
    .innerJoin(ownerUser, eq(ownerUser.id, shops.ownerId))
    .leftJoin(customerUser, eq(customerUser.id, bookings.customerId))
    .where(eq(bookings.id, bookingId))
    .limit(1);
  if (!row) return undefined;
  return {
    customer:
      row.customerId && row.customerName && row.customerEmail
        ? {
            id: row.customerId,
            name: row.customerName,
            email: row.customerEmail,
            isActive: row.customerActive ?? false,
          }
        : null,
    barber: {
      id: row.barberId,
      name: row.barberName,
      email: row.barberEmail,
      isActive: row.barberActive,
    },
    shop: { name: row.shopName, slug: row.shopSlug, timezone: row.shopTimezone },
  };
}

export type ShopOwner = {
  owner: Party;
  shop: { id: string; name: string; slug: string; rejectReason: string | null };
};

/** The owner of a shop, for approve/reject emails (task 8.2, triggered by 9.2). */
export async function findShopOwner(db: DbOrTx, shopId: string): Promise<ShopOwner | undefined> {
  const [row] = await db
    .select({
      ownerId: users.id,
      ownerName: users.name,
      ownerEmail: users.email,
      ownerActive: users.isActive,
      shopId: shops.id,
      shopName: shops.name,
      shopSlug: shops.slug,
      rejectReason: shops.rejectReason,
    })
    .from(shops)
    .innerJoin(users, eq(users.id, shops.ownerId))
    .where(eq(shops.id, shopId))
    .limit(1);
  if (!row) return undefined;
  return {
    owner: {
      id: row.ownerId,
      name: row.ownerName,
      email: row.ownerEmail,
      isActive: row.ownerActive,
    },
    shop: {
      id: row.shopId,
      name: row.shopName,
      slug: row.shopSlug,
      rejectReason: row.rejectReason,
    },
  };
}

/** A review with the parties of its bell rows (task 8.3). Comment text is read here, never from the event. */
export async function findReviewForNotification(db: DbOrTx, reviewId: string) {
  const [row] = await db
    .select({
      id: reviews.id,
      rating: reviews.rating,
      comment: reviews.comment,
      isHidden: reviews.isHidden,
      customerId: customerUser.id,
      customerActive: customerUser.isActive,
      ownerId: ownerUser.id,
      ownerActive: ownerUser.isActive,
      shopName: shops.name,
    })
    .from(reviews)
    .innerJoin(shops, eq(shops.id, reviews.shopId))
    .innerJoin(ownerUser, eq(ownerUser.id, shops.ownerId))
    .innerJoin(customerUser, eq(customerUser.id, reviews.customerId))
    .where(eq(reviews.id, reviewId))
    .limit(1);
  return row;
}

// ---- In-app rows (task 8.3) ----

export type NewNotification = {
  userId: string;
  type: NotificationType;
  title: string;
  body: string | null;
  link: string | null;
};

/** One INSERT per event. */
export async function insertNotifications(db: DbOrTx, rows: NewNotification[]): Promise<void> {
  if (rows.length === 0) return;
  await db.insert(notifications).values(rows);
}

const notificationColumns = {
  id: notifications.id,
  userId: notifications.userId,
  type: notifications.type,
  title: notifications.title,
  body: notifications.body,
  link: notifications.link,
  readAt: notifications.readAt,
  createdAt: notifications.createdAt,
};

export type NotificationRow = {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: Date | null;
  createdAt: Date;
};

export async function listForUser(
  db: DbOrTx,
  userId: string,
  options: { unreadOnly: boolean; page: number; limit: number },
): Promise<{ rows: NotificationRow[]; total: number; unreadCount: number }> {
  const filter = options.unreadOnly
    ? and(eq(notifications.userId, userId), isNull(notifications.readAt))
    : eq(notifications.userId, userId);
  const [rows, [totals], [unread]] = await Promise.all([
    db
      .select(notificationColumns)
      .from(notifications)
      .where(filter)
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(options.limit)
      .offset((options.page - 1) * options.limit),
    db.select({ n: count() }).from(notifications).where(filter),
    db
      .select({ n: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt))),
  ]);
  return { rows, total: totals?.n ?? 0, unreadCount: unread?.n ?? 0 };
}

export async function findNotification(
  db: DbOrTx,
  id: string,
): Promise<NotificationRow | undefined> {
  const [row] = await db
    .select(notificationColumns)
    .from(notifications)
    .where(eq(notifications.id, id))
    .limit(1);
  return row;
}

/** Idempotent: an already-read row keeps its first `read_at`. Returns the row after the update. */
export async function markRead(db: DbOrTx, id: string): Promise<NotificationRow | undefined> {
  await db
    .update(notifications)
    .set({ readAt: sql`now()`, updatedAt: sql`now()` })
    .where(and(eq(notifications.id, id), isNull(notifications.readAt)));
  return findNotification(db, id);
}

export async function markAllRead(db: DbOrTx, userId: string): Promise<number> {
  const rows = await db
    .update(notifications)
    .set({ readAt: sql`now()`, updatedAt: sql`now()` })
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))
    .returning({ id: notifications.id });
  return rows.length;
}
