import { PLATFORM_TIMEZONE, type AdminStats, type StatsRange } from '@barber/shared';
import { and, asc, desc, eq, gt, gte, ne, sql } from 'drizzle-orm';
import type { DbOrTx } from '../../../db/client';
import { bookings, shops, users } from '../../../db/schema';

/** Day and month boundaries of the platform time zone, as UTC instants (spec 9.5 rule 1). */
export type StatsWindow = {
  now: Date;
  todayStart: Date;
  tomorrowStart: Date;
  monthStart: Date;
  nextMonthStart: Date;
};

const tz = sql.raw(`'${PLATFORM_TIMEZONE}'`);

export async function userCounts(db: DbOrTx, w: StatsWindow): Promise<AdminStats['users']> {
  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      customers: sql<number>`count(*) FILTER (WHERE ${users.role} = 'customer')::int`,
      barbers: sql<number>`count(*) FILTER (WHERE ${users.role} = 'barber')::int`,
      admins: sql<number>`count(*) FILTER (WHERE ${users.role} = 'admin')::int`,
      inactive: sql<number>`count(*) FILTER (WHERE NOT ${users.isActive})::int`,
      newThisMonth: sql<number>`count(*) FILTER (WHERE ${users.createdAt} >= ${w.monthStart})::int`,
    })
    .from(users);
  return {
    total: Number(row?.total ?? 0),
    customers: Number(row?.customers ?? 0),
    barbers: Number(row?.barbers ?? 0),
    admins: Number(row?.admins ?? 0),
    inactive: Number(row?.inactive ?? 0),
    newThisMonth: Number(row?.newThisMonth ?? 0),
  };
}

export async function shopCounts(db: DbOrTx): Promise<AdminStats['shops']> {
  const [row] = await db
    .select({
      pending: sql<number>`count(*) FILTER (WHERE ${shops.status} = 'pending' AND ${shops.submittedAt} IS NOT NULL)::int`,
      approved: sql<number>`count(*) FILTER (WHERE ${shops.status} = 'approved')::int`,
      rejected: sql<number>`count(*) FILTER (WHERE ${shops.status} = 'rejected')::int`,
      suspended: sql<number>`count(*) FILTER (WHERE ${shops.status} = 'suspended')::int`,
      drafts: sql<number>`count(*) FILTER (WHERE ${shops.status} = 'pending' AND ${shops.submittedAt} IS NULL)::int`,
    })
    .from(shops);
  return {
    pending: Number(row?.pending ?? 0),
    approved: Number(row?.approved ?? 0),
    rejected: Number(row?.rejected ?? 0),
    suspended: Number(row?.suspended ?? 0),
    drafts: Number(row?.drafts ?? 0),
  };
}

/** Today and this month: non-cancelled bookings by start time. Upcoming: active and not started (rule 2). */
export async function bookingCounts(db: DbOrTx, w: StatsWindow): Promise<AdminStats['bookings']> {
  const live = ne(bookings.status, 'cancelled');
  const [row] = await db
    .select({
      today: sql<number>`count(*) FILTER (WHERE ${live} AND ${bookings.startsAt} >= ${w.todayStart} AND ${bookings.startsAt} < ${w.tomorrowStart})::int`,
      thisMonth: sql<number>`count(*) FILTER (WHERE ${live} AND ${bookings.startsAt} >= ${w.monthStart} AND ${bookings.startsAt} < ${w.nextMonthStart})::int`,
      upcoming: sql<number>`count(*) FILTER (WHERE ${bookings.status} IN ('pending', 'confirmed') AND ${bookings.startsAt} > ${w.now})::int`,
    })
    .from(bookings)
    .where(
      // Only the rows any of the three counts can touch, so the starts_at index helps.
      gte(bookings.startsAt, w.monthStart < w.todayStart ? w.monthStart : w.todayStart),
    );
  return {
    today: Number(row?.today ?? 0),
    thisMonth: Number(row?.thisMonth ?? 0),
    upcoming: Number(row?.upcoming ?? 0),
  };
}

/** One point per day (30d, 90d) or month (12m), oldest first, zeros where nothing happened (rule 3). */
export async function bookingSeries(
  db: DbOrTx,
  range: StatsRange,
  w: StatsWindow,
): Promise<AdminStats['series']> {
  const monthly = range === '12m';
  const steps = range === '30d' ? 30 : range === '90d' ? 90 : 12;
  const unit = sql.raw(monthly ? `'1 month'` : `'1 day'`);
  const trunc = sql.raw(monthly ? `'month'` : `'day'`);
  const format = sql.raw(monthly ? `'YYYY-MM'` : `'YYYY-MM-DD'`);
  const back = sql.raw(`'${steps - 1} ${monthly ? 'months' : 'days'}'`);
  // Local date of "now", then the first bucket `steps - 1` units before it.
  const localNow = sql`(${w.now}::timestamptz AT TIME ZONE ${tz})`;
  const result = await db.execute<{ date: string; bookings: number; cancelled: number }>(sql`
    WITH buckets AS (
      SELECT generate_series(
        date_trunc(${trunc}, ${localNow}) - ${back}::interval,
        date_trunc(${trunc}, ${localNow}),
        ${unit}::interval
      ) AS bucket
    ), range AS (
      SELECT (min(bucket) AT TIME ZONE ${tz}) AS from_utc,
             ((max(bucket) + ${unit}::interval) AT TIME ZONE ${tz}) AS to_utc
      FROM buckets
    ), counted AS (
      SELECT date_trunc(${trunc}, b.starts_at AT TIME ZONE ${tz}) AS bucket,
             count(*) FILTER (WHERE b.status <> 'cancelled')::int AS bookings,
             count(*) FILTER (WHERE b.status = 'cancelled')::int AS cancelled
      FROM bookings b, range r
      WHERE b.starts_at >= r.from_utc AND b.starts_at < r.to_utc
      GROUP BY 1
    )
    SELECT to_char(k.bucket, ${format}) AS date,
           COALESCE(c.bookings, 0)::int AS bookings,
           COALESCE(c.cancelled, 0)::int AS cancelled
    FROM buckets k LEFT JOIN counted c ON c.bucket = k.bucket
    ORDER BY k.bucket`);
  return {
    bucket: monthly ? 'month' : 'day',
    points: result.rows.map((r) => ({
      date: r.date,
      bookings: Number(r.bookings),
      cancelled: Number(r.cancelled),
    })),
  };
}

/** Public shops with at least one review, best rated first, max 5 (rule 5). */
export async function topShops(db: DbOrTx, w: StatsWindow): Promise<AdminStats['topShops']> {
  const monthBookings = sql<number>`(
    SELECT count(*)::int FROM ${bookings} b
    WHERE b.shop_id = ${shops.id} AND b.status <> 'cancelled'
      AND b.starts_at >= ${w.monthStart} AND b.starts_at < ${w.nextMonthStart}
  )`;
  const rows = await db
    .select({
      id: shops.id,
      name: shops.name,
      slug: shops.slug,
      city: shops.city,
      avgRating: shops.avgRating,
      reviewCount: shops.reviewCount,
      bookingsThisMonth: monthBookings,
    })
    .from(shops)
    .innerJoin(users, eq(users.id, shops.ownerId))
    .where(and(eq(shops.status, 'approved'), eq(users.isActive, true), gt(shops.reviewCount, 0)))
    .orderBy(desc(shops.avgRating), desc(shops.reviewCount), asc(shops.name), asc(shops.id))
    .limit(5);
  return rows.map((r) => ({
    ...r,
    avgRating: Number(r.avgRating),
    bookingsThisMonth: Number(r.bookingsThisMonth),
  }));
}
