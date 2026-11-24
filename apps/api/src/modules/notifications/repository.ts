import { eq } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { DbOrTx } from '../../db/client';
import { bookings, shops, users } from '../../db/schema';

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
