import { addDaysIso, type BarberDashboard } from '@barber/shared';
import type { Db } from '../../db/client';
import { dayRange, localDateOf } from '../availability/slot-engine';
import { getOwnShop } from '../shops/ownership';
import * as repo from './repository';
import { mondayOf, toBarberBooking } from './service';

/** `GET /barber/dashboard` (spec 6.5). Every date is shop-local; it works for every shop status. */
export function createBarberDashboardService({
  db,
  now = () => new Date(),
}: {
  db: Db;
  now?: () => Date;
}) {
  async function dashboard(userId: string): Promise<BarberDashboard> {
    const at = now();
    const shop = await getOwnShop(db, userId);
    const tz = shop.timezone;
    const today = localDateOf(at, tz);
    const monday = mondayOf(today);
    const week = {
      start: dayRange(monday, tz).start,
      end: dayRange(addDaysIso(monday, 7), tz).start,
    };

    const [todayRows, next, counts, rating] = await Promise.all([
      repo.dayBookings(db, shop.id, dayRange(today, tz)),
      repo.nextActiveBooking(db, shop.id, at),
      repo.dashboardCounts(db, shop.id, at, week),
      repo.shopRating(db, shop.id),
    ]);
    return {
      timezone: tz,
      today,
      shopStatus: shop.status,
      todayBookings: todayRows.map((row) => toBarberBooking(row, at)),
      nextCustomer: next ? toBarberBooking(next, at) : null,
      counts: { today: todayRows.length, ...counts },
      rating,
    };
  }

  return { dashboard };
}

export type BarberDashboardService = ReturnType<typeof createBarberDashboardService>;
