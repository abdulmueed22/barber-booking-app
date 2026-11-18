import {
  CUSTOMER_CHANGE_CUTOFF_MIN,
  MAX_UPCOMING_BOOKINGS,
  type BookingDetail,
  type BookingSummary,
  type CreateBookingBody,
} from '@barber/shared';
import type { Db, DbOrTx } from '../../db/client';
import { AppError, notFound } from '../../lib/errors';
import { logger } from '../../lib/logger';
import { isExclusionViolation } from '../../lib/pgErrors';
import { dateWindowReason, isOnSlotGrid, localDateOf } from '../availability/slot-engine';
import type { SlotShop } from '../availability/slots-repository';
import { computeDay, loadBookableShop, resolveBookingInputs } from '../availability/slots-service';
import { emitSafely, noopBookingEvents, type BookingEvents } from './events';
import * as repo from './repository';

const MINUTE_MS = 60_000;

export const slotTaken = () => new AppError(409, 'SLOT_TAKEN', 'This time was just taken');
export const slotUnavailable = () =>
  new AppError(409, 'SLOT_UNAVAILABLE', 'This time is no longer available');
const bookingNotFound = () => notFound('Booking not found');
const notYourBooking = () =>
  new AppError(403, 'FORBIDDEN', 'This booking belongs to another customer');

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
        throw new AppError(409, 'BOOKING_OVERLAP', 'You already have a booking at this time');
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
    const row = await repo.findBooking(db, id);
    if (!row) throw bookingNotFound();
    if (row.customerId !== customerId) throw notYourBooking();
    return toDetail(row, now());
  }

  return { create, get };
}

export type BookingService = ReturnType<typeof createBookingService>;
