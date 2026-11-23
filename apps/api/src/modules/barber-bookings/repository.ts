import type {
  BarberBookingSort,
  BookingActor,
  BookingServiceLine,
  BookingStatus,
} from '@barber/shared';
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  ilike,
  inArray,
  lt,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import type { DbOrTx } from '../../db/client';
import { bookings, shops, staff, timeOff, users } from '../../db/schema';
import type { Range } from '../availability/time-off';
import { serviceLines, toServiceLines } from '../bookings/repository';

/**
 * Drizzle queries of the barber bookings module (spec 6.1). Every list query is limited to one shop.
 * Customer columns are name, phone and email only; `customer_id` never leaves this file's callers.
 */

export type BarberRow = {
  id: string;
  shopId: string;
  status: BookingStatus;
  startsAt: Date;
  endsAt: Date;
  totalPrice: number;
  note: string | null;
  cancelReason: string | null;
  cancelledBy: BookingActor | null;
  cancelledAt: Date | null;
  createdAt: Date;
  isWalkIn: boolean;
  walkInName: string | null;
  staff: { id: string; name: string };
  customer: { name: string; phone: string | null; email: string } | null;
  services: BookingServiceLine[];
};

const columns = {
  id: bookings.id,
  shopId: bookings.shopId,
  status: bookings.status,
  startsAt: bookings.startsAt,
  endsAt: bookings.endsAt,
  totalPrice: bookings.totalPrice,
  note: bookings.note,
  cancelReason: bookings.cancelReason,
  cancelledBy: bookings.cancelledBy,
  cancelledAt: bookings.cancelledAt,
  createdAt: bookings.createdAt,
  isWalkIn: bookings.isWalkIn,
  walkInName: bookings.walkInName,
  staffId: staff.id,
  staffName: staff.name,
  customerName: users.name,
  customerPhone: users.phone,
  customerEmail: users.email,
  services: serviceLines,
};

function selectRows(db: DbOrTx) {
  return db
    .select(columns)
    .from(bookings)
    .innerJoin(staff, eq(staff.id, bookings.staffId))
    .leftJoin(users, eq(users.id, bookings.customerId));
}

type RawRow = Awaited<ReturnType<typeof selectRows>>[number];

function toRow(r: RawRow): BarberRow {
  return {
    id: r.id,
    shopId: r.shopId,
    status: r.status,
    startsAt: r.startsAt,
    endsAt: r.endsAt,
    totalPrice: Number(r.totalPrice),
    note: r.note,
    cancelReason: r.cancelReason,
    cancelledBy: r.cancelledBy,
    cancelledAt: r.cancelledAt,
    createdAt: r.createdAt,
    isWalkIn: r.isWalkIn,
    walkInName: r.walkInName,
    staff: { id: r.staffId, name: r.staffName },
    customer:
      r.customerName !== null && r.customerEmail !== null
        ? { name: r.customerName, phone: r.customerPhone, email: r.customerEmail }
        : null,
    services: toServiceLines(r.services),
  };
}

/** One booking by id, from any shop: the service decides 403 vs 404. */
export async function findBarberBooking(db: DbOrTx, id: string): Promise<BarberRow | undefined> {
  const [row] = await selectRows(db).where(eq(bookings.id, id)).limit(1);
  return row ? toRow(row) : undefined;
}

/** `\`, `%` and `_` match themselves (Postgres LIKE uses `\` as the default escape). */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

export type ListFilters = {
  range: Partial<Range>;
  statuses?: BookingStatus[];
  staffId?: string;
  q?: string;
  sort: BarberBookingSort;
  page: number;
  limit: number;
};

export async function listShopBookings(
  db: DbOrTx,
  shopId: string,
  f: ListFilters,
): Promise<{ data: BarberRow[]; total: number }> {
  const conditions: (SQL | undefined)[] = [eq(bookings.shopId, shopId)];
  if (f.range.start) conditions.push(gte(bookings.startsAt, f.range.start));
  if (f.range.end) conditions.push(lt(bookings.startsAt, f.range.end));
  if (f.statuses) conditions.push(inArray(bookings.status, f.statuses));
  if (f.staffId) conditions.push(eq(bookings.staffId, f.staffId));
  if (f.q) {
    const pattern = `%${escapeLike(f.q)}%`;
    conditions.push(
      or(
        ilike(users.name, pattern),
        ilike(users.email, pattern),
        ilike(users.phone, pattern),
        ilike(bookings.walkInName, pattern),
      ),
    );
  }
  const where = and(...conditions);
  const order = f.sort === 'starts_at' ? asc(bookings.startsAt) : desc(bookings.startsAt);
  const [rows, [totalRow]] = await Promise.all([
    selectRows(db)
      .where(where)
      .orderBy(order, asc(bookings.id))
      .limit(f.limit)
      .offset((f.page - 1) * f.limit),
    db
      .select({ n: count() })
      .from(bookings)
      .leftJoin(users, eq(users.id, bookings.customerId))
      .where(where),
  ]);
  return { data: rows.map(toRow), total: Number(totalRow?.n ?? 0) };
}

/** Every booking of the shop overlapping `range`, any status, sorted by start then staff name. */
export async function rangeBookings(
  db: DbOrTx,
  shopId: string,
  range: Range,
  limit: number,
): Promise<BarberRow[]> {
  const rows = await selectRows(db)
    .where(
      and(
        eq(bookings.shopId, shopId),
        lt(bookings.startsAt, range.end),
        gt(bookings.endsAt, range.start),
      ),
    )
    .orderBy(asc(bookings.startsAt), asc(staff.name), asc(bookings.id))
    .limit(limit);
  return rows.map(toRow);
}

/** Staff for the calendar: every active staff member, plus inactive ones with a booking in the range. */
export async function calendarStaff(db: DbOrTx, shopId: string, bookedStaffIds: readonly string[]) {
  const rows = await db
    .select({ id: staff.id, name: staff.name, photoUrl: staff.photoUrl, isActive: staff.isActive })
    .from(staff)
    .where(
      and(
        eq(staff.shopId, shopId),
        bookedStaffIds.length > 0
          ? or(eq(staff.isActive, true), inArray(staff.id, [...bookedStaffIds]))
          : eq(staff.isActive, true),
      ),
    )
    .orderBy(asc(staff.createdAt), asc(staff.id));
  return rows;
}

/** Time off of the shop overlapping `range`, with ids and reasons (for display). */
export async function rangeTimeOff(db: DbOrTx, shopId: string, range: Range) {
  return db
    .select({
      id: timeOff.id,
      staffId: timeOff.staffId,
      startsAt: timeOff.startsAt,
      endsAt: timeOff.endsAt,
      reason: timeOff.reason,
    })
    .from(timeOff)
    .where(
      and(
        eq(timeOff.shopId, shopId),
        lt(timeOff.startsAt, range.end),
        gt(timeOff.endsAt, range.start),
      ),
    )
    .orderBy(asc(timeOff.startsAt));
}

export type StatusChange = {
  id: string;
  shopId: string;
  from: BookingStatus;
  to: BookingStatus;
  at: Date;
  cancel?: { reason: string; by: BookingActor };
};

/**
 * Guarded status update: only changes the row while it still has `from`, so a parallel customer cancel
 * or a second barber tab is never overwritten. Returns false when no row changed.
 */
export async function setStatus(db: DbOrTx, c: StatusChange): Promise<boolean> {
  const rows = await db
    .update(bookings)
    .set({
      status: c.to,
      updatedAt: c.at,
      ...(c.cancel
        ? { cancelReason: c.cancel.reason, cancelledBy: c.cancel.by, cancelledAt: c.at }
        : {}),
    })
    .where(and(eq(bookings.id, c.id), eq(bookings.shopId, c.shopId), eq(bookings.status, c.from)))
    .returning({ id: bookings.id });
  return rows.length > 0;
}

/** Dashboard (spec 6.5). */

/** Bookings starting in `range`, every status except cancelled, ascending. */
export async function dayBookings(db: DbOrTx, shopId: string, range: Range): Promise<BarberRow[]> {
  const rows = await selectRows(db)
    .where(
      and(
        eq(bookings.shopId, shopId),
        gte(bookings.startsAt, range.start),
        lt(bookings.startsAt, range.end),
        ne(bookings.status, 'cancelled'),
      ),
    )
    .orderBy(asc(bookings.startsAt), asc(staff.name), asc(bookings.id));
  return rows.map(toRow);
}

/** The first active booking that has not ended yet: in progress, later today or on a later day. */
export async function nextActiveBooking(
  db: DbOrTx,
  shopId: string,
  now: Date,
): Promise<BarberRow | undefined> {
  const [row] = await selectRows(db)
    .where(
      and(
        eq(bookings.shopId, shopId),
        inArray(bookings.status, ['pending', 'confirmed']),
        gt(bookings.endsAt, now),
      ),
    )
    .orderBy(asc(bookings.startsAt), asc(bookings.id))
    .limit(1);
  return row ? toRow(row) : undefined;
}

/** Pending requests still ahead, and this week's bookings (every status but cancelled), in one query. */
export async function dashboardCounts(
  db: DbOrTx,
  shopId: string,
  now: Date,
  week: Range,
): Promise<{ pendingRequests: number; thisWeek: number }> {
  const [row] = await db
    .select({
      pendingRequests:
        sql<number>`count(*) filter (where ${bookings.status} = 'pending' and ${bookings.startsAt} >= ${now})`.mapWith(
          Number,
        ),
      thisWeek:
        sql<number>`count(*) filter (where ${bookings.status} <> 'cancelled' and ${bookings.startsAt} >= ${week.start} and ${bookings.startsAt} < ${week.end})`.mapWith(
          Number,
        ),
    })
    .from(bookings)
    .where(eq(bookings.shopId, shopId));
  return { pendingRequests: row?.pendingRequests ?? 0, thisWeek: row?.thisWeek ?? 0 };
}

/** Rating columns of the shop (written by reviews in Phase 7). */
export async function shopRating(db: DbOrTx, shopId: string) {
  const [row] = await db
    .select({ average: shops.avgRating, count: shops.reviewCount })
    .from(shops)
    .where(eq(shops.id, shopId))
    .limit(1);
  return { average: Number(row?.average ?? 0), count: row?.count ?? 0 };
}
