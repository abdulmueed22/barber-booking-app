import {
  CUSTOMER_CHANGE_CUTOFF_MIN,
  MAX_UPCOMING_BOOKINGS,
  type BookingDetail,
  type BookingSummary,
  type CancelBookingBody,
  type CreateBookingBody,
  type MyBookingsQuery,
  type Paginated,
  type RescheduleBookingBody,
  type RescheduleSlotsQuery,
  type SlotsResponse,
} from '@barber/shared';
import type { Db, DbOrTx } from '../../db/client';
import { AppError, notFound } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { isExclusionViolation } from '../../lib/pgErrors';
import {
  canTransition,
  dateWindowReason,
  isOnSlotGrid,
  localDateOf,
} from '../availability/slot-engine';
import type { SlotShop } from '../availability/slots-repository';
import {
  computeDay,
  loadBookableShop,
  resolveBookingInputs,
  slotsResponse,
} from '../availability/slots-service';
import { canEditReview, canReviewBooking } from '../reviews/rules';
import { emitSafely, noopBookingEvents, type BookingEvents } from './events';
import * as repo from './repository';

const MINUTE_MS = 60_000;

export const slotTaken = () => new AppError(409, 'SLOT_TAKEN', 'This time was just taken');
export const slotUnavailable = () =>
  new AppError(409, 'SLOT_UNAVAILABLE', 'This time is no longer available');
const bookingNotFound = () => notFound('Booking not found');
const notYourBooking = () =>
  new AppError(403, 'FORBIDDEN', 'This booking belongs to another customer');
const invalidStatus = () =>
  new AppError(409, 'INVALID_BOOKING_STATUS', 'This booking can no longer be changed');
const changeWindowClosed = () =>
  new AppError(
    409,
    'CHANGE_WINDOW_CLOSED',
    'Bookings can be changed until 2 hours before the start',
  );
const emailNotVerified = () =>
  new AppError(403, 'EMAIL_NOT_VERIFIED', 'Verify your email to book appointments');
const bookingOverlap = () =>
  new AppError(409, 'BOOKING_OVERLAP', 'You already have a booking at this time');

/** Customer cancel/reschedule window and active status (FR-BOOK-06). */
export function customerCanChange(row: Pick<repo.BookingRow, 'status' | 'startsAt'>, now: Date) {
  return (
    (row.status === 'pending' || row.status === 'confirmed') &&
    row.startsAt.getTime() - now.getTime() >= CUSTOMER_CHANGE_CUTOFF_MIN * MINUTE_MS
  );
}

export function toSummary(row: repo.BookingRow, now: Date): BookingSummary {
  const can = customerCanChange(row, now);
  const { address: _a, phone: _p, lat: _la, lng: _ln, autoConfirm: _c, ...shop } = row.shop;
  return {
    id: row.id,
    status: row.status,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    totalPrice: row.totalPrice,
    shop,
    staff: row.staff,
    services: row.services,
    canCancel: can,
    canReschedule: can,
    review: row.review
      ? { id: row.review.id, rating: row.review.rating, canEdit: canEditReview(row.review, now) }
      : null,
    canReview: canReviewBooking({ status: row.status, hasReview: row.review !== null }),
  };
}

export function toDetail(row: repo.BookingRow, now: Date): BookingDetail {
  const { autoConfirm: _c, ...shop } = row.shop;
  return {
    ...toSummary(row, now),
    shop,
    note: row.note,
    cancelReason: row.cancelReason,
    cancelledBy: row.cancelledBy,
    cancelledAt: row.cancelledAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Rule checks a start must pass before any lock (spec 5.3 rule 1): on the grid, within the date window,
 * not before min notice. Anything else is decided by the in-transaction re-check.
 */
export function assertStartAllowed(shop: SlotShop, startsAt: Date, now: Date): string {
  const date = localDateOf(startsAt, shop.timezone);
  if (
    !isOnSlotGrid(startsAt, shop) ||
    dateWindowReason(date, shop.timezone, now, shop.maxDaysAhead) !== null ||
    startsAt.getTime() < now.getTime() + shop.minNoticeMin * MINUTE_MS
  ) {
    throw slotUnavailable();
  }
  return date;
}

/**
 * Re-checks one start inside the transaction (spec 5.3 rule 5) and returns the staff free at it.
 * Missing because staff are busy → SLOT_TAKEN; missing for another rule → SLOT_UNAVAILABLE.
 */
export async function freeStaffAt(
  tx: DbOrTx,
  args: {
    shop: SlotShop;
    date: string;
    startsAt: Date;
    staffIds: string[];
    durationMin: number;
    now: Date;
    excludeBookingId?: string;
  },
): Promise<string[]> {
  const day = await computeDay(tx, args);
  const slot = day.slots.find((s) => s.start.getTime() === args.startsAt.getTime());
  if (slot) return slot.staffIds;
  const free = await computeDay(tx, { ...args, ignoreBusy: true });
  const ruleOk = free.slots.some((s) => s.start.getTime() === args.startsAt.getTime());
  throw ruleOk ? slotTaken() : slotUnavailable();
}

export function createBookingService({
  db,
  events = noopBookingEvents,
  now = () => new Date(),
}: {
  db: Db;
  events?: BookingEvents;
  now?: () => Date;
}) {
  async function loadDetail(id: string, at: Date): Promise<BookingDetail> {
    const row = await repo.findBooking(db, id);
    if (!row) throw bookingNotFound();
    return toDetail(row, at);
  }

  /** `POST /bookings` (spec 5.3). */
  async function create(customerId: string, body: CreateBookingBody): Promise<BookingDetail> {
    const at = now();
    // Before any slot work (spec 2.6).
    if (!(await repo.isEmailVerified(db, customerId))) throw emailNotVerified();
    const shop = await loadBookableShop(db, body.shopId);
    const inputs = await resolveBookingInputs(db, shop.id, body.serviceIds, body.staffId);
    const startsAt = new Date(body.startsAt);
    const date = assertStartAllowed(shop, startsAt, at);
    const endsAt = new Date(startsAt.getTime() + inputs.durationMin * MINUTE_MS);

    const id = await db.transaction(async (tx) => {
      await repo.lockCustomer(tx, customerId);
      if ((await repo.countUpcoming(tx, customerId, at)) >= MAX_UPCOMING_BOOKINGS) {
        throw new AppError(
          409,
          'BOOKING_LIMIT',
          `You already have ${MAX_UPCOMING_BOOKINGS} upcoming bookings`,
        );
      }
      if (await repo.hasCustomerOverlap(tx, customerId, { start: startsAt, end: endsAt })) {
        throw bookingOverlap();
      }
      const free = await freeStaffAt(tx, {
        shop,
        date,
        startsAt,
        staffIds: inputs.staffIds,
        durationMin: inputs.durationMin,
        now: at,
      });

      // "Any staff": try each free staff in turn; a parallel booking that won the race shows up as 23P01.
      for (const staffId of free) {
        try {
          return await tx.transaction((sp) =>
            repo.insertBooking(sp, {
              customerId,
              shopId: shop.id,
              staffId,
              startsAt,
              endsAt,
              status: shop.autoConfirm ? 'confirmed' : 'pending',
              totalPrice: inputs.totalPrice,
              note: body.note ? body.note : null,
              services: inputs.services.map((s) => ({
                serviceId: s.id,
                name: s.name,
                price: s.price,
                durationMin: s.durationMin,
              })),
            }),
          );
        } catch (error) {
          if (!isExclusionViolation(error, 'no_staff_overlap')) throw error;
        }
      }
      throw slotTaken();
    });

    const detail = await loadDetail(id, at);
    logger.info({ bookingId: id, shopId: shop.id, status: detail.status }, 'booking_created');
    await emitSafely(events, 'created', detail);
    return detail;
  }

  /** `GET /bookings/:id`: the customer's own booking only (ownership checked here, ARCHITECTURE §6). */
  async function get(customerId: string, id: string): Promise<BookingDetail> {
    return toDetail(await loadOwn(customerId, id), now());
  }

  /** The customer's own booking, or 404 / 403 (ownership checked here, ARCHITECTURE §6). */
  async function loadOwn(customerId: string, id: string): Promise<repo.BookingRow> {
    const row = await repo.findBooking(db, id);
    if (!row) throw bookingNotFound();
    if (row.customerId !== customerId) throw notYourBooking();
    return row;
  }

  /** FR-BOOK-06: active status, and the current start at least 2 hours away. */
  function assertCustomerCanChange(row: repo.BookingRow, at: Date): void {
    if (!canTransition(row.status, 'cancelled')) throw invalidStatus();
    if (!customerCanChange(row, at)) throw changeWindowClosed();
  }

  /** `GET /bookings/me` (spec 5.6 rule 1). */
  async function listMine(
    customerId: string,
    query: MyBookingsQuery,
  ): Promise<Paginated<BookingSummary>> {
    const at = now();
    const { data, total } = await repo.listCustomerBookings(db, customerId, query.tab, query, at);
    return {
      data: data.map((row) => toSummary(row, at)),
      meta: { page: query.page, limit: query.limit, total },
    };
  }

  /** `POST /bookings/:id/cancel` (spec 5.6 rule 2). */
  async function cancel(
    customerId: string,
    id: string,
    body: CancelBookingBody,
  ): Promise<BookingDetail> {
    const at = now();
    const row = await loadOwn(customerId, id);
    assertCustomerCanChange(row, at);
    const changed = await repo.cancelActiveBooking(db, id, {
      reason: body.reason ? body.reason : null,
      by: 'customer',
      at,
    });
    // 0 rows: a parallel barber action finished it first.
    if (!changed) throw invalidStatus();
    const detail = await loadDetail(id, at);
    logger.info({ bookingId: id }, 'booking_cancelled');
    await emitSafely(events, 'cancelled', detail);
    return detail;
  }

  /** `PATCH /bookings/:id`: new time and optionally another barber, same services (spec 5.6 rule 3). */
  async function reschedule(
    customerId: string,
    id: string,
    body: RescheduleBookingBody,
  ): Promise<BookingDetail> {
    const at = now();
    const row = await loadOwn(customerId, id);
    assertCustomerCanChange(row, at);
    // Same time with the same (or any) barber is no change: keep the status, fire no event.
    if (
      new Date(body.startsAt).getTime() === row.startsAt.getTime() &&
      (body.staffId === null || body.staffId === row.staff.id)
    ) {
      return toDetail(row, at);
    }
    const shop = await loadBookableShop(db, row.shop.id);
    const serviceIds = row.services.map((s) => s.serviceId);
    const inputs = await resolveBookingInputs(db, shop.id, serviceIds, body.staffId);
    // Durations stay as booked; only the time and the barber change.
    const durationMin = row.services.reduce((sum, s) => sum + s.durationMin, 0);
    const startsAt = new Date(body.startsAt);
    const date = assertStartAllowed(shop, startsAt, at);
    const endsAt = new Date(startsAt.getTime() + durationMin * MINUTE_MS);

    await db.transaction(async (tx) => {
      // Customer first, then the booking: the same lock order as create, so a parallel create and
      // reschedule by one customer run in turn and the overlap check cannot be raced.
      await repo.lockCustomer(tx, customerId);
      await repo.lockBooking(tx, id);
      if (await repo.hasCustomerOverlap(tx, customerId, { start: startsAt, end: endsAt }, id)) {
        throw bookingOverlap();
      }
      const free = await freeStaffAt(tx, {
        shop,
        date,
        startsAt,
        staffIds: inputs.staffIds,
        durationMin,
        now: at,
        excludeBookingId: id,
      });
      // Manual-confirm shops agreed to the old time only, so the booking waits for confirmation again.
      const status = shop.autoConfirm ? 'confirmed' : 'pending';
      for (const staffId of free) {
        let moved: boolean;
        try {
          moved = await tx.transaction((sp) =>
            repo.moveBooking(sp, id, { staffId, startsAt, endsAt, status, at }),
          );
        } catch (error) {
          if (isExclusionViolation(error, 'no_staff_overlap')) continue;
          throw error;
        }
        if (!moved) throw invalidStatus();
        return;
      }
      throw slotTaken();
    });

    const detail = await loadDetail(id, at);
    logger.info({ bookingId: id, status: detail.status }, 'booking_rescheduled');
    await emitSafely(events, 'rescheduled', detail);
    return detail;
  }

  /** `GET /bookings/:id/slots`: slots for moving this booking, its own time left out (spec 5.6 rule 5). */
  async function rescheduleSlots(
    customerId: string,
    id: string,
    query: RescheduleSlotsQuery,
  ): Promise<SlotsResponse> {
    const at = now();
    const row = await loadOwn(customerId, id);
    if (!canTransition(row.status, 'cancelled')) throw invalidStatus();
    const shop = await loadBookableShop(db, row.shop.id);
    const serviceIds = row.services.map((s) => s.serviceId);
    const { staffIds } = await resolveBookingInputs(db, shop.id, serviceIds, query.staffId);
    const durationMin = row.services.reduce((sum, s) => sum + s.durationMin, 0);
    return slotsResponse(db, {
      shop,
      date: query.date,
      staffIds,
      durationMin,
      now: at,
      excludeBookingId: id,
    });
  }

  return { create, get, listMine, cancel, reschedule, rescheduleSlots };
}

export type BookingService = ReturnType<typeof createBookingService>;
