import { ACTIVE_BOOKING_STATUSES, type ShopHoursDay, type ShopStatus } from '@barber/shared';
import { and, asc, countDistinct, eq, gt, inArray, lt, ne, sql } from 'drizzle-orm';
import type { DbOrTx } from '../../db/client';
import { bookings, services, shops, staff, staffServices, timeOff, users } from '../../db/schema';
import { publicShopWhere } from '../shops/public-repository';
import type { Range } from './time-off';

/** Data loaders for slot generation (spec 5.2). Every function works on `db` or a transaction. */

export type SlotShop = {
  id: string;
  timezone: string;
  minNoticeMin: number;
  maxDaysAhead: number;
  autoConfirm: boolean;
  hours: ShopHoursDay[];
};

type HoursJson = {
  weekday: number;
  isClosed: boolean;
  opensAt: string | null;
  closesAt: string | null;
};

const hhmm = (value: string | null) => (value ? value.slice(0, 5) : null);

/** Hours as one JSON array. The shop id is qualified by hand: with a single-table FROM, Drizzle renders `${shops.id}` unqualified, which would bind to `h.id`. */
const slotShopColumns = {
  id: shops.id,
  timezone: shops.timezone,
  minNoticeMin: shops.minNoticeMin,
  maxDaysAhead: shops.maxDaysAhead,
  autoConfirm: shops.autoConfirm,
  hours: sql<HoursJson[] | null>`(
    SELECT json_agg(json_build_object(
      'weekday', h.weekday, 'isClosed', h.is_closed,
      'opensAt', h.opens_at::text, 'closesAt', h.closes_at::text) ORDER BY h.weekday)
    FROM shop_hours h WHERE h.shop_id = "shops"."id")`,
};

type SlotShopRow = Omit<SlotShop, 'hours'> & { hours: HoursJson[] | null };

function toSlotShop(row: SlotShopRow): SlotShop {
  return {
    ...row,
    hours: (row.hours ?? []).map((h) => ({
      weekday: h.weekday,
      isClosed: h.isClosed,
      opensAt: hhmm(h.opensAt),
      closesAt: hhmm(h.closesAt),
    })),
  };
}

/** A public shop (approved, owner active) with its hours, in one query. Undefined when not public. */
export async function loadShopForSlots(db: DbOrTx, shopId: string): Promise<SlotShop | undefined> {
  const [row] = await db
    .select(slotShopColumns)
    .from(shops)
    .innerJoin(users, eq(users.id, shops.ownerId))
    .where(and(publicShopWhere, eq(shops.id, shopId)))
    .limit(1);
  return row ? toSlotShop(row) : undefined;
}

/**
 * The same shape for the barber's own shop (looked up by owner), whatever its status, plus that status
 * (walk-ins, calendar; spec 6.1, 6.4). One query instead of `getOwnShop` + a second load (Phase 6 review).
 */
export async function loadOwnShopForSlots(
  db: DbOrTx,
  ownerId: string,
): Promise<(SlotShop & { status: ShopStatus }) | undefined> {
  const [row] = await db
    .select({ ...slotShopColumns, status: shops.status })
    .from(shops)
    .where(eq(shops.ownerId, ownerId))
    .limit(1);
  if (!row) return undefined;
  const { status, ...rest } = row;
  return { ...toSlotShop(rest), status };
}

export type ServiceRow = {
  id: string;
  shopId: string;
  name: string;
  price: number;
  durationMin: number;
  isActive: boolean;
};

export async function loadServices(db: DbOrTx, ids: readonly string[]): Promise<ServiceRow[]> {
  if (ids.length === 0) return [];
  const rows = await db
    .select({
      id: services.id,
      shopId: services.shopId,
      name: services.name,
      price: services.price,
      durationMin: services.durationMin,
      isActive: services.isActive,
    })
    .from(services)
    .where(inArray(services.id, [...ids]));
  return rows.map((r) => ({ ...r, price: Number(r.price) }));
}

/** Active staff of the shop who offer every one of `serviceIds`, oldest first (owner row first). */
export async function loadCandidateStaff(
  db: DbOrTx,
  shopId: string,
  serviceIds: readonly string[],
): Promise<string[]> {
  const rows = await db
    .select({ id: staff.id })
    .from(staff)
    .innerJoin(staffServices, eq(staffServices.staffId, staff.id))
    .where(
      and(
        eq(staff.shopId, shopId),
        eq(staff.isActive, true),
        inArray(staffServices.serviceId, [...serviceIds]),
      ),
    )
    .groupBy(staff.id, staff.createdAt)
    .having(eq(countDistinct(staffServices.serviceId), serviceIds.length))
    .orderBy(asc(staff.createdAt), asc(staff.id));
  return rows.map((r) => r.id);
}

/** Time off of the shop (shop-wide and staff) overlapping `range`. */
export async function loadTimeOff(
  db: DbOrTx,
  shopId: string,
  range: Range,
): Promise<(Range & { staffId: string | null })[]> {
  const rows = await db
    .select({ staffId: timeOff.staffId, start: timeOff.startsAt, end: timeOff.endsAt })
    .from(timeOff)
    .where(
      and(
        eq(timeOff.shopId, shopId),
        lt(timeOff.startsAt, range.end),
        gt(timeOff.endsAt, range.start),
      ),
    );
  return rows;
}

/** Active bookings of `staffIds` overlapping `range`, optionally leaving one booking out (reschedule). */
export async function loadBusy(
  db: DbOrTx,
  staffIds: readonly string[],
  range: Range,
  excludeBookingId?: string,
): Promise<(Range & { staffId: string })[]> {
  if (staffIds.length === 0) return [];
  return db
    .select({ staffId: bookings.staffId, start: bookings.startsAt, end: bookings.endsAt })
    .from(bookings)
    .where(
      and(
        inArray(bookings.staffId, [...staffIds]),
        inArray(bookings.status, [...ACTIVE_BOOKING_STATUSES]),
        lt(bookings.startsAt, range.end),
        gt(bookings.endsAt, range.start),
        excludeBookingId ? ne(bookings.id, excludeBookingId) : undefined,
      ),
    );
}
