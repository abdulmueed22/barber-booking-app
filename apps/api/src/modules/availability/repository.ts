import { ACTIVE_BOOKING_STATUSES, type ShopHoursDay, type TimeOffItem } from '@barber/shared';
import { and, asc, count, eq, gt, inArray, lt, sql } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client';
import { bookings, shopHours, staff, timeOff } from '../../db/schema';

/** Replaces all 7 rows in one statement (unique on shop_id + weekday). */
export async function upsertHours(
  db: DbOrTx,
  shopId: string,
  hours: readonly ShopHoursDay[],
): Promise<void> {
  await db
    .insert(shopHours)
    .values(hours.map((h) => ({ ...h, shopId })))
    .onConflictDoUpdate({
      target: [shopHours.shopId, shopHours.weekday],
      set: {
        isClosed: sql`excluded.is_closed`,
        opensAt: sql`excluded.opens_at`,
        closesAt: sql`excluded.closes_at`,
        updatedAt: sql`now()`,
      },
    });
}

export async function staffRows(db: DbOrTx, ids: readonly string[]) {
  if (ids.length === 0) return [];
  return db
    .select({ id: staff.id, shopId: staff.shopId })
    .from(staff)
    .where(inArray(staff.id, [...ids]));
}

/** Entries of the shop whose range overlaps `[startsAt, endsAt)`. The service applies the staff rule. */
export async function listOverlappingTimeOff(
  db: DbOrTx,
  shopId: string,
  range: { startsAt: Date; endsAt: Date },
): Promise<{ id: string; staffId: string | null; start: Date; end: Date }[]> {
  return db
    .select({
      id: timeOff.id,
      staffId: timeOff.staffId,
      start: timeOff.startsAt,
      end: timeOff.endsAt,
    })
    .from(timeOff)
    .where(
      and(
        eq(timeOff.shopId, shopId),
        lt(timeOff.startsAt, range.endsAt),
        gt(timeOff.endsAt, range.startsAt),
      ),
    );
}

export async function insertTimeOff(
  db: DbOrTx,
  row: { shopId: string; staffId: string | null; startsAt: Date; endsAt: Date; reason?: string },
): Promise<string> {
  const [created] = await db.insert(timeOff).values(row).returning({ id: timeOff.id });
  if (!created) throw new Error('insertTimeOff returned no row');
  return created.id;
}

/** Pending and confirmed bookings in the range: all staff for shop-wide time off, else that staff. */
export async function countOverlappingBookings(
  db: DbOrTx,
  shopId: string,
  entry: { staffId: string | null; startsAt: Date; endsAt: Date },
): Promise<number> {
  const [row] = await db
    .select({ n: count() })
    .from(bookings)
    .where(
      and(
        eq(bookings.shopId, shopId),
        inArray(bookings.status, [...ACTIVE_BOOKING_STATUSES]),
        lt(bookings.startsAt, entry.endsAt),
        gt(bookings.endsAt, entry.startsAt),
        entry.staffId === null ? undefined : eq(bookings.staffId, entry.staffId),
      ),
    );
  return row?.n ?? 0;
}

const timeOffColumns = {
  id: timeOff.id,
  staffId: timeOff.staffId,
  staffName: staff.name,
  startsAt: timeOff.startsAt,
  endsAt: timeOff.endsAt,
  reason: timeOff.reason,
};

type TimeOffRow = {
  id: string;
  staffId: string | null;
  staffName: string | null;
  startsAt: Date;
  endsAt: Date;
  reason: string | null;
};

const toItem = (row: TimeOffRow): TimeOffItem => ({
  ...row,
  startsAt: row.startsAt.toISOString(),
  endsAt: row.endsAt.toISOString(),
});

/** Entries of the shop overlapping `[from, to)`; `to` undefined = no upper bound. */
export async function listTimeOff(
  db: DbOrTx,
  shopId: string,
  from: Date,
  to: Date | undefined,
): Promise<TimeOffItem[]> {
  const rows = await db
    .select(timeOffColumns)
    .from(timeOff)
    .leftJoin(staff, eq(staff.id, timeOff.staffId))
    .where(
      and(
        eq(timeOff.shopId, shopId),
        gt(timeOff.endsAt, from),
        to ? lt(timeOff.startsAt, to) : undefined,
      ),
    )
    .orderBy(asc(timeOff.startsAt));
  return rows.map(toItem);
}

export async function findTimeOffItem(db: DbOrTx, id: string): Promise<TimeOffItem | undefined> {
  const [row] = await db
    .select(timeOffColumns)
    .from(timeOff)
    .leftJoin(staff, eq(staff.id, timeOff.staffId))
    .where(eq(timeOff.id, id));
  return row ? toItem(row) : undefined;
}

export async function timeOffOwner(
  db: DbOrTx,
  id: string,
): Promise<{ id: string; shopId: string } | undefined> {
  const [row] = await db
    .select({ id: timeOff.id, shopId: timeOff.shopId })
    .from(timeOff)
    .where(eq(timeOff.id, id));
  return row;
}

export async function deleteTimeOff(db: DbOrTx, id: string): Promise<void> {
  await db.delete(timeOff).where(eq(timeOff.id, id));
}
