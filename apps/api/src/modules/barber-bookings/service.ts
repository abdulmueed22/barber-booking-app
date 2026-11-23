import {
  addDaysIso,
  CALENDAR_MAX_BOOKINGS,
  weekdayOf,
  type BarberBooking,
  type BarberBookingAction,
  type BarberBookingsQuery,
  type BarberCalendar,
  type BarberCalendarQuery,
  type BarberCancelBody,
  type Paginated,
} from '@barber/shared';
import type { Db } from '../../db/client';
import { notFound } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { dayRange } from '../availability/slot-engine';
import { loadOwnShopForSlots } from '../availability/slots-repository';
import { emitSafely, noopBookingEvents, type BookingEvents } from '../bookings/events';
import { findBooking } from '../bookings/repository';
import { toDetail } from '../bookings/service';
import { getOwnShop, noShop, notOwner } from '../shops/ownership';
import * as repo from './repository';
import { ACTION_TARGET, assertBarberAction, barberActions, invalidBookingStatus } from './rules';

const bookingNotFound = () => notFound('Booking not found');

/** API shape of a barber row; `actions` depend on the clock, so they are computed per request. */
export function toBarberBooking(row: repo.BarberRow, now: Date): BarberBooking {
  return {
    id: row.id,
    status: row.status,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    totalPrice: row.totalPrice,
    staff: row.staff,
    services: row.services,
    customer: row.customer,
    isWalkIn: row.isWalkIn,
    walkInName: row.walkInName,
    note: row.note,
    cancelReason: row.cancelReason,
    cancelledBy: row.cancelledBy,
    cancelledAt: row.cancelledAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    actions: barberActions(row, now),
  };
}

/** Monday of the ISO week that holds `date` (weekday 0 = Sunday). */
export function mondayOf(date: string): string {
  return addDaysIso(date, -((weekdayOf(date) + 6) % 7));
}

export function createBarberBookingService({
  db,
  events = noopBookingEvents,
  now = () => new Date(),
}: {
  db: Db;
  events?: BookingEvents;
  now?: () => Date;
}) {
  /** The booking, checked against the caller's shop: unknown → 404, another shop → 403 NOT_OWNER. */
  async function loadOwned(userId: string, id: string) {
    const shop = await getOwnShop(db, userId);
    const row = await repo.findBarberBooking(db, id);
    if (!row) throw bookingNotFound();
    if (row.shopId !== shop.id) throw notOwner();
    return { shop, row };
  }

  /** `GET /barber/bookings` (spec 6.1 rule 3). */
  async function list(userId: string, q: BarberBookingsQuery): Promise<Paginated<BarberBooking>> {
    const shop = await getOwnShop(db, userId);
    const at = now();
    const { data, total } = await repo.listShopBookings(db, shop.id, {
      range: {
        ...(q.from ? { start: dayRange(q.from, shop.timezone).start } : {}),
        ...(q.to ? { end: dayRange(q.to, shop.timezone).end } : {}),
      },
      ...(q.status ? { statuses: q.status } : {}),
      ...(q.staffId ? { staffId: q.staffId } : {}),
      ...(q.q ? { q: q.q } : {}),
      sort: q.sort,
      page: q.page,
      limit: q.limit,
    });
    return {
      data: data.map((row) => toBarberBooking(row, at)),
      meta: { page: q.page, limit: q.limit, total },
    };
  }

  /** `GET /barber/bookings/calendar` (spec 6.1 rule 4). */
  async function calendar(userId: string, q: BarberCalendarQuery): Promise<BarberCalendar> {
    const own = await getOwnShop(db, userId);
    const shop = await loadOwnShopForSlots(db, own.id);
    if (!shop) throw noShop();
    const from = q.view === 'week' ? mondayOf(q.date) : q.date;
    const to = q.view === 'week' ? addDaysIso(from, 6) : from;
    const range = {
      start: dayRange(from, shop.timezone).start,
      end: dayRange(to, shop.timezone).end,
    };

    const [rows, timeOff] = await Promise.all([
      repo.rangeBookings(db, shop.id, range, CALENDAR_MAX_BOOKINGS + 1),
      repo.rangeTimeOff(db, shop.id, range),
    ]);
    if (rows.length > CALENDAR_MAX_BOOKINGS) {
      logger.warn({ shopId: shop.id }, 'calendar_truncated');
      rows.length = CALENDAR_MAX_BOOKINGS;
    }
    const staff = await repo.calendarStaff(db, shop.id, [...new Set(rows.map((r) => r.staff.id))]);

    const dates = Array.from({ length: q.view === 'week' ? 7 : 1 }, (_, i) => addDaysIso(from, i));
    const at = now();
    return {
      timezone: shop.timezone,
      view: q.view,
      from,
      to,
      days: dates.map((date) => {
        const h = shop.hours.find((d) => d.weekday === weekdayOf(date));
        const open = h && !h.isClosed && h.opensAt && h.closesAt;
        return {
          date,
          isClosed: !open,
          opensAt: open ? h.opensAt : null,
          closesAt: open ? h.closesAt : null,
        };
      }),
      staff,
      timeOff: timeOff.map((t) => ({
        id: t.id,
        staffId: t.staffId,
        startsAt: t.startsAt.toISOString(),
        endsAt: t.endsAt.toISOString(),
        reason: t.reason,
      })),
      bookings: rows.map((row) => toBarberBooking(row, at)),
    };
  }

  /** `GET /barber/bookings/:id`. */
  async function get(userId: string, id: string): Promise<BarberBooking> {
    const { row } = await loadOwned(userId, id);
    return toBarberBooking(row, now());
  }

  /** The four status routes (spec 6.1 rules 5–9). */
  async function changeStatus(
    userId: string,
    id: string,
    action: BarberBookingAction,
    body?: BarberCancelBody,
  ): Promise<BarberBooking> {
    const at = now();
    const { shop, row } = await loadOwned(userId, id);
    assertBarberAction(row, action, at);

    // One guarded UPDATE is its own transaction; zero rows means someone else changed the booking first.
    const changed = await repo.setStatus(db, {
      id,
      shopId: shop.id,
      from: row.status,
      to: ACTION_TARGET[action],
      at,
      ...(action === 'cancel' && body ? { cancel: { reason: body.reason, by: 'barber' } } : {}),
    });
    const fresh = await repo.findBarberBooking(db, id);
    if (!fresh) throw bookingNotFound();
    if (!changed) throw invalidBookingStatus(fresh.status);

    logger.info(
      { bookingId: id, shopId: shop.id, action, status: fresh.status },
      'barber_booking_action',
    );
    if (!fresh.isWalkIn && (action === 'confirm' || action === 'cancel')) {
      const detailRow = await findBooking(db, id);
      if (detailRow) {
        await emitSafely(
          events,
          action === 'confirm' ? 'confirmed' : 'cancelled',
          toDetail(detailRow, at),
        );
      }
    }
    return toBarberBooking(fresh, at);
  }

  return { list, calendar, get, changeStatus };
}

export type BarberBookingService = ReturnType<typeof createBarberBookingService>;
