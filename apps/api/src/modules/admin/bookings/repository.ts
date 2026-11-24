import type { AdminBookingItem, AdminBookingListQuery } from '@barber/shared';
import { and, asc, desc, eq, gte, ilike, inArray, lt, or, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { DbOrTx } from '../../../db/client';
import { bookingServices, bookings, shops, staff, users } from '../../../db/schema';
import { containsPattern } from '../search';
import { platformDayStart } from '../time';

const customers = alias(users, 'customer');

/** Every booking on the platform, newest start first (task 9.6). Read-only. */
export async function listBookings(
  db: DbOrTx,
  q: AdminBookingListQuery,
): Promise<{ rows: AdminBookingItem[]; total: number }> {
  const pattern = q.q ? containsPattern(q.q) : undefined;
  const where = and(
    q.shopId ? eq(bookings.shopId, q.shopId) : undefined,
    q.status ? eq(bookings.status, q.status) : undefined,
    q.from ? gte(bookings.startsAt, platformDayStart(q.from)) : undefined,
    q.to ? lt(bookings.startsAt, platformDayStart(q.to, 1)) : undefined,
    pattern
      ? or(
          ilike(customers.name, pattern),
          ilike(customers.email, pattern),
          ilike(bookings.walkInName, pattern),
        )
      : undefined,
  );

  const [rows, [count]] = await Promise.all([
    db
      .select({
        id: bookings.id,
        startsAt: bookings.startsAt,
        endsAt: bookings.endsAt,
        status: bookings.status,
        totalPrice: bookings.totalPrice,
        isWalkIn: bookings.isWalkIn,
        walkInName: bookings.walkInName,
        note: bookings.note,
        cancelReason: bookings.cancelReason,
        cancelledBy: bookings.cancelledBy,
        createdAt: bookings.createdAt,
        shopId: shops.id,
        shopName: shops.name,
        shopSlug: shops.slug,
        shopTimezone: shops.timezone,
        staffId: staff.id,
        staffName: staff.name,
        customerId: customers.id,
        customerName: customers.name,
        customerEmail: customers.email,
        customerPhone: customers.phone,
      })
      .from(bookings)
      .innerJoin(shops, eq(shops.id, bookings.shopId))
      .innerJoin(staff, eq(staff.id, bookings.staffId))
      .leftJoin(customers, eq(customers.id, bookings.customerId))
      .where(where)
      .orderBy(desc(bookings.startsAt), desc(bookings.id))
      .limit(q.limit)
      .offset((q.page - 1) * q.limit),
    db
      .select({ n: sql<number>`count(*)::int` })
      .from(bookings)
      .leftJoin(customers, eq(customers.id, bookings.customerId))
      .where(where),
  ]);

  // One query for all services of the page (no N+1).
  const ids = rows.map((r) => r.id);
  const serviceRows =
    ids.length === 0
      ? []
      : await db
          .select({
            bookingId: bookingServices.bookingId,
            name: bookingServices.serviceName,
            price: bookingServices.priceAtBooking,
            durationMin: bookingServices.durationAtBooking,
          })
          .from(bookingServices)
          .where(inArray(bookingServices.bookingId, ids))
          .orderBy(asc(bookingServices.serviceName));
  const servicesOf = new Map<string, AdminBookingItem['services']>();
  for (const s of serviceRows) {
    const list = servicesOf.get(s.bookingId) ?? [];
    list.push({ name: s.name, price: Number(s.price), durationMin: s.durationMin });
    servicesOf.set(s.bookingId, list);
  }

  return {
    total: Number(count?.n ?? 0),
    rows: rows.map((r) => ({
      id: r.id,
      startsAt: r.startsAt.toISOString(),
      endsAt: r.endsAt.toISOString(),
      status: r.status,
      totalPrice: Number(r.totalPrice),
      isWalkIn: r.isWalkIn,
      walkInName: r.walkInName,
      note: r.note,
      cancelReason: r.cancelReason,
      cancelledBy: r.cancelledBy,
      createdAt: r.createdAt.toISOString(),
      shop: { id: r.shopId, name: r.shopName, slug: r.shopSlug, timezone: r.shopTimezone },
      staff: { id: r.staffId, name: r.staffName },
      customer:
        r.customerId && r.customerName && r.customerEmail
          ? {
              id: r.customerId,
              name: r.customerName,
              email: r.customerEmail,
              phone: r.customerPhone,
            }
          : null,
      services: servicesOf.get(r.id) ?? [],
    })),
  };
}
