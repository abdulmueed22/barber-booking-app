import {
  ACTIVE_BOOKING_STATUSES,
  type BookingActor,
  type BookingServiceLine,
  type BookingStatus,
  type BookingTab,
} from '@barber/shared';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  inArray,
  lt,
  ne,
  notInArray,
  or,
  sql,
} from 'drizzle-orm';
import type { DbOrTx, DbTx } from '../../db/client';
import { bookingServices, bookings, reviews, shops, staff, users } from '../../db/schema';
import type { Range } from '../availability/time-off';

/** Drizzle queries of the bookings module (spec 5.3, 5.6). Explicit columns; `customer_id` is never returned to clients. */

const ACTIVE = [...ACTIVE_BOOKING_STATUSES];

/** `SELECT … FOR UPDATE` on the customer, so one customer's bookings are created one at a time. */
export async function lockCustomer(tx: DbTx, customerId: string): Promise<void> {
  await tx.select({ id: users.id }).from(users).where(eq(users.id, customerId)).for('update');
}

/** Spec 2.6 rule 5: only `POST /bookings` needs a verified email. */
export async function isEmailVerified(db: DbOrTx, userId: string): Promise<boolean> {
  const [row] = await db
    .select({ emailVerified: users.emailVerified })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return row?.emailVerified ?? false;
}

export async function countUpcoming(db: DbOrTx, customerId: string, now: Date): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(bookings)
    .where(
      and(
        eq(bookings.customerId, customerId),
        inArray(bookings.status, ACTIVE),
        gte(bookings.startsAt, now),
      ),
    );
  return Number(row?.n ?? 0);
}

/** True when the customer has an active booking overlapping `range` (any shop). */
export async function hasCustomerOverlap(
  db: DbOrTx,
  customerId: string,
  range: Range,
  excludeBookingId?: string,
): Promise<boolean> {
  const [row] = await db
    .select({ id: bookings.id })
    .from(bookings)
    .where(
      and(
        eq(bookings.customerId, customerId),
        inArray(bookings.status, ACTIVE),
        lt(bookings.startsAt, range.end),
        gt(bookings.endsAt, range.start),
        excludeBookingId ? ne(bookings.id, excludeBookingId) : undefined,
      ),
    )
    .limit(1);
  return row !== undefined;
}

export type NewBooking = {
  /** Null for a walk-in (spec 6.4). */
  customerId: string | null;
  shopId: string;
  staffId: string;
  startsAt: Date;
  endsAt: Date;
  status: BookingStatus;
  totalPrice: number;
  note: string | null;
  isWalkIn?: boolean;
  walkInName?: string | null;
  services: { serviceId: string; name: string; price: number; durationMin: number }[];
};

/** Inserts the booking and its service lines (prices and durations copied). Returns the id. */
export async function insertBooking(tx: DbOrTx, b: NewBooking): Promise<string> {
  const [row] = await tx
    .insert(bookings)
    .values({
      customerId: b.customerId,
      shopId: b.shopId,
      staffId: b.staffId,
      startsAt: b.startsAt,
      endsAt: b.endsAt,
      status: b.status,
      totalPrice: b.totalPrice,
      note: b.note,
      isWalkIn: b.isWalkIn ?? false,
      walkInName: b.walkInName ?? null,
    })
    .returning({ id: bookings.id });
  await tx.insert(bookingServices).values(
    b.services.map((s) => ({
      bookingId: row!.id,
      serviceId: s.serviceId,
      serviceName: s.name,
      priceAtBooking: s.price,
      durationAtBooking: s.durationMin,
    })),
  );
  return row!.id;
}

export type ServiceLineJson = {
  serviceId: string;
  name: string;
  price: string | number;
  durationMin: number;
};

/** Service lines of a booking as one JSON array (copied name, price and duration). Shared with barber-bookings. */
export const serviceLines = sql<ServiceLineJson[] | null>`(
  SELECT json_agg(json_build_object(
    'serviceId', bs.service_id, 'name', bs.service_name,
    'price', bs.price_at_booking, 'durationMin', bs.duration_at_booking) ORDER BY bs.created_at, bs.service_name)
  FROM booking_services bs WHERE bs.booking_id = ${bookings.id})`;

const bookingColumns = {
  id: bookings.id,
  customerId: bookings.customerId,
  status: bookings.status,
  startsAt: bookings.startsAt,
  endsAt: bookings.endsAt,
  totalPrice: bookings.totalPrice,
  note: bookings.note,
  cancelReason: bookings.cancelReason,
  cancelledBy: bookings.cancelledBy,
  cancelledAt: bookings.cancelledAt,
  createdAt: bookings.createdAt,
  shopId: shops.id,
  shopSlug: shops.slug,
  shopName: shops.name,
  shopLogoUrl: shops.logoUrl,
  shopCity: shops.city,
  shopArea: shops.area,
  shopTimezone: shops.timezone,
  shopAddress: shops.address,
  shopPhone: shops.phone,
  shopLat: shops.lat,
  shopLng: shops.lng,
  shopAutoConfirm: shops.autoConfirm,
  staffId: staff.id,
  staffName: staff.name,
  services: serviceLines,
  reviewId: reviews.id,
  reviewRating: reviews.rating,
  reviewCreatedAt: reviews.createdAt,
  reviewIsHidden: reviews.isHidden,
};

export type BookingRow = {
  id: string;
  customerId: string | null;
  status: BookingStatus;
  startsAt: Date;
  endsAt: Date;
  totalPrice: number;
  note: string | null;
  cancelReason: string | null;
  cancelledBy: BookingActor | null;
  cancelledAt: Date | null;
  createdAt: Date;
  shop: {
    id: string;
    slug: string;
    name: string;
    logoUrl: string | null;
    city: string | null;
    area: string | null;
    timezone: string;
    address: string | null;
    phone: string | null;
    lat: number | null;
    lng: number | null;
    autoConfirm: boolean;
  };
  staff: { id: string; name: string };
  services: BookingServiceLine[];
  /** The booking's review, hidden or not (Phase 7). */
  review: { id: string; rating: number; createdAt: Date; isHidden: boolean } | null;
};

type RawRow = Awaited<ReturnType<typeof selectBookings>>[number];

function selectBookings(db: DbOrTx) {
  return db
    .select(bookingColumns)
    .from(bookings)
    .innerJoin(shops, eq(shops.id, bookings.shopId))
    .innerJoin(staff, eq(staff.id, bookings.staffId))
    .leftJoin(reviews, eq(reviews.bookingId, bookings.id));
}

function toRow(r: RawRow): BookingRow {
  return {
    id: r.id,
    customerId: r.customerId,
    status: r.status,
    startsAt: r.startsAt,
    endsAt: r.endsAt,
    totalPrice: Number(r.totalPrice),
    note: r.note,
    cancelReason: r.cancelReason,
    cancelledBy: r.cancelledBy,
    cancelledAt: r.cancelledAt,
    createdAt: r.createdAt,
    shop: {
      id: r.shopId,
      slug: r.shopSlug,
      name: r.shopName,
      logoUrl: r.shopLogoUrl,
      city: r.shopCity,
      area: r.shopArea,
      timezone: r.shopTimezone,
      address: r.shopAddress,
      phone: r.shopPhone,
      lat: r.shopLat ?? null,
      lng: r.shopLng ?? null,
      autoConfirm: r.shopAutoConfirm,
    },
    staff: { id: r.staffId, name: r.staffName },
    services: toServiceLines(r.services),
    review:
      r.reviewId && r.reviewRating !== null && r.reviewCreatedAt && r.reviewIsHidden !== null
        ? {
            id: r.reviewId,
            rating: r.reviewRating,
            createdAt: r.reviewCreatedAt,
            isHidden: r.reviewIsHidden,
          }
        : null,
  };
}

export function toServiceLines(json: ServiceLineJson[] | null): BookingServiceLine[] {
  return (json ?? []).map((s) => ({
    serviceId: s.serviceId,
    name: s.name,
    price: Number(s.price),
    durationMin: s.durationMin,
  }));
}

export async function findBooking(db: DbOrTx, id: string): Promise<BookingRow | undefined> {
  const [row] = await selectBookings(db).where(eq(bookings.id, id)).limit(1);
  return row ? toRow(row) : undefined;
}

/** Upcoming = active and not started; past = everything else of the customer (spec 5.6 rule 1). */
export async function listCustomerBookings(
  db: DbOrTx,
  customerId: string,
  tab: BookingTab,
  page: { page: number; limit: number },
  now: Date,
): Promise<{ data: BookingRow[]; total: number }> {
  const upcoming = and(inArray(bookings.status, ACTIVE), gte(bookings.startsAt, now));
  const past = or(notInArray(bookings.status, ACTIVE), lt(bookings.startsAt, now));
  const where = and(eq(bookings.customerId, customerId), tab === 'upcoming' ? upcoming : past);
  const [rows, [totalRow]] = await Promise.all([
    selectBookings(db)
      .where(where)
      .orderBy(
        tab === 'upcoming' ? asc(bookings.startsAt) : desc(bookings.startsAt),
        asc(bookings.id),
      )
      .limit(page.limit)
      .offset((page.page - 1) * page.limit),
    db.select({ n: count() }).from(bookings).where(where),
  ]);
  return { data: rows.map(toRow), total: Number(totalRow?.n ?? 0) };
}

/** The booking row locked for a change (cancel, reschedule). */
export async function lockBooking(tx: DbTx, id: string): Promise<void> {
  await tx.select({ id: bookings.id }).from(bookings).where(eq(bookings.id, id)).for('update');
}

/** Customer cancel. Only an active row changes, so a parallel barber action is never overwritten. */
export async function cancelActiveBooking(
  db: DbOrTx,
  id: string,
  change: { reason: string | null; by: BookingActor; at: Date },
): Promise<boolean> {
  const rows = await db
    .update(bookings)
    .set({
      status: 'cancelled',
      cancelReason: change.reason,
      cancelledBy: change.by,
      cancelledAt: change.at,
      updatedAt: change.at,
    })
    .where(and(eq(bookings.id, id), inArray(bookings.status, ACTIVE)))
    .returning({ id: bookings.id });
  return rows.length > 0;
}

export async function moveBooking(
  db: DbOrTx,
  id: string,
  change: { staffId: string; startsAt: Date; endsAt: Date; status: BookingStatus; at: Date },
): Promise<boolean> {
  const rows = await db
    .update(bookings)
    .set({
      staffId: change.staffId,
      startsAt: change.startsAt,
      endsAt: change.endsAt,
      status: change.status,
      // A new time gets fresh reminders (spec 8.4 rule 5).
      reminder24hSentAt: null,
      reminder1hSentAt: null,
      updatedAt: change.at,
    })
    .where(and(eq(bookings.id, id), inArray(bookings.status, ACTIVE)))
    .returning({ id: bookings.id });
  return rows.length > 0;
}
