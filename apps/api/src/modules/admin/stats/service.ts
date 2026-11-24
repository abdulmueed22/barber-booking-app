import { PLATFORM_TIMEZONE, type AdminStats, type StatsRange } from '@barber/shared';
import { formatInTimeZone } from 'date-fns-tz';
import type { Db } from '../../../db/client';
import { platformDayStart } from '../time';
import * as repo from './repository';

/** Today's and this month's boundaries in the platform time zone. */
export function statsWindow(now: Date): repo.StatsWindow {
  const today = formatInTimeZone(now, PLATFORM_TIMEZONE, 'yyyy-MM-dd');
  const [y, m] = today.split('-').map(Number) as [number, number];
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
  return {
    now,
    todayStart: platformDayStart(today),
    tomorrowStart: platformDayStart(today, 1),
    monthStart: platformDayStart(`${today.slice(0, 7)}-01`),
    nextMonthStart: platformDayStart(next),
  };
}

/** Admin dashboard numbers (task 9.5). Four queries in parallel. */
export function createStatsService({ db, now = () => new Date() }: { db: Db; now?: () => Date }) {
  async function stats(range: StatsRange): Promise<AdminStats> {
    const current = now();
    const w = statsWindow(current);
    const [users, shops, bookings, series, topShops] = await Promise.all([
      repo.userCounts(db, w),
      repo.shopCounts(db),
      repo.bookingCounts(db, w),
      repo.bookingSeries(db, range, w),
      repo.topShops(db, w),
    ]);
    return { users, shops, bookings, series, topShops, generatedAt: current.toISOString() };
  }
  return { stats };
}

export type StatsService = ReturnType<typeof createStatsService>;
