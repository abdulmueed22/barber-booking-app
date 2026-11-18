import {
  NEXT_AVAILABLE_SEARCH_DAYS,
  sumServices,
  type SlotsQuery,
  type SlotsResponse,
} from '@barber/shared';
import type { Db, DbOrTx } from '../../db/client';
import { AppError, notFound } from '../../lib/errors';
import {
  addDaysIso,
  dateWindowReason,
  dayRange,
  generateSlots,
  localDateOf,
  type EngineResult,
} from './slot-engine';
import {
  loadBusy,
  loadCandidateStaff,
  loadServices,
  loadShopForSlots,
  loadTimeOff,
  type ServiceRow,
  type SlotShop,
} from './slots-repository';

/** Slot lookup (spec 5.2). The helpers are shared with booking creation and reschedule (5.3, 5.6). */

export const shopNotFound = () => notFound('Shop not found');

export const serviceUnavailable = (
  serviceIds: string[],
  message = 'A service you picked is not available',
) => new AppError(400, 'SERVICE_UNAVAILABLE', message, { serviceIds });

export const staffUnavailable = () =>
  new AppError(400, 'STAFF_UNAVAILABLE', 'This barber does not offer every service you picked');

/** The public shop, or 404 "Shop not found" (same answer as an unknown id). */
export async function loadBookableShop(db: DbOrTx, shopId: string): Promise<SlotShop> {
  const shop = await loadShopForSlots(db, shopId);
  if (!shop) throw shopNotFound();
  return shop;
}

export type BookingInputs = {
  services: ServiceRow[];
  /** Candidate staff, in pick order. A single id when `staffId` was given. */
  staffIds: string[];
  durationMin: number;
  totalPrice: number;
};

/**
 * Checks the services and staff of a booking request (rules 2–3 of spec 5.2).
 * Unknown, inactive or foreign services → 400 SERVICE_UNAVAILABLE; a staff who cannot do them all → 400 STAFF_UNAVAILABLE.
 */
export async function resolveBookingInputs(
  db: DbOrTx,
  shopId: string,
  serviceIds: readonly string[],
  staffId?: string | null,
): Promise<BookingInputs> {
  const [rows, candidates] = await Promise.all([
    loadServices(db, serviceIds),
    loadCandidateStaff(db, shopId, serviceIds),
  ]);
  const bad = serviceIds.filter((id) => {
    const row = rows.find((r) => r.id === id);
    return !row || !row.isActive || row.shopId !== shopId;
  });
  if (bad.length > 0) throw serviceUnavailable(bad);

  let staffIds = candidates;
  if (staffId) {
    if (!candidates.includes(staffId)) throw staffUnavailable();
    staffIds = [staffId];
  } else if (candidates.length === 0) {
    throw serviceUnavailable([...serviceIds], 'No barber offers this combination of services');
  }

  const services = serviceIds.map((id) => rows.find((r) => r.id === id)!);
  return { services, staffIds, ...sumServices(services) };
}

type DayArgs = {
  shop: SlotShop;
  date: string;
  staffIds: readonly string[];
  durationMin: number;
  now: Date;
  excludeBookingId?: string;
  /** Skip bookings: tells "taken" apart from "breaks a rule" when a start is missing. */
  ignoreBusy?: boolean;
};

/** Loads one day's time off and bookings and runs the engine. */
export async function computeDay(db: DbOrTx, args: DayArgs): Promise<EngineResult> {
  const { shop, date, staffIds, durationMin, now, excludeBookingId, ignoreBusy } = args;
  const early = dateWindowReason(date, shop.timezone, now, shop.maxDaysAhead);
  if (early) return { slots: [], reason: early };
  const range = dayRange(date, shop.timezone);
  const [timeOff, busy] = await Promise.all([
    loadTimeOff(db, shop.id, range),
    ignoreBusy ? Promise.resolve([]) : loadBusy(db, staffIds, range, excludeBookingId),
  ]);
  return generateSlots({
    date,
    timezone: shop.timezone,
    now,
    durationMin,
    hours: shop.hours,
    staffIds,
    timeOff,
    busy,
    minNoticeMin: shop.minNoticeMin,
    maxDaysAhead: shop.maxDaysAhead,
  });
}

/**
 * First date after `date` with a free slot, within 14 days and the shop's max days ahead.
 * Time off and bookings for the whole span load in one query each.
 */
export async function findNextAvailableDate(db: DbOrTx, args: DayArgs): Promise<string | null> {
  const { shop, date, staffIds, durationMin, now, excludeBookingId } = args;
  const today = localDateOf(now, shop.timezone);
  const lastDate = addDaysIso(today, shop.maxDaysAhead);
  const first = date < today ? today : addDaysIso(date, 1);
  const days: string[] = [];
  for (let i = 0; i < NEXT_AVAILABLE_SEARCH_DAYS; i += 1) {
    const day = addDaysIso(first, i);
    if (day > lastDate) break;
    days.push(day);
  }
  if (days.length === 0) return null;

  const span = {
    start: dayRange(days[0]!, shop.timezone).start,
    end: dayRange(days.at(-1)!, shop.timezone).end,
  };
  const [timeOff, busy] = await Promise.all([
    loadTimeOff(db, shop.id, span),
    loadBusy(db, staffIds, span, excludeBookingId),
  ]);
  for (const day of days) {
    const { slots } = generateSlots({
      date: day,
      timezone: shop.timezone,
      now,
      durationMin,
      hours: shop.hours,
      staffIds,
      timeOff,
      busy,
      minNoticeMin: shop.minNoticeMin,
      maxDaysAhead: shop.maxDaysAhead,
    });
    if (slots.length > 0) return day;
  }
  return null;
}

/** Builds the API response for one day, adding `nextAvailableDate` when the day is empty. */
export async function slotsResponse(db: DbOrTx, args: DayArgs): Promise<SlotsResponse> {
  const { slots, reason } = await computeDay(db, args);
  const nextAvailableDate =
    slots.length === 0 && reason !== 'too_far' ? await findNextAvailableDate(db, args) : null;
  return {
    date: args.date,
    timezone: args.shop.timezone,
    durationMin: args.durationMin,
    slots: slots.map((s) => ({
      start: s.start.toISOString(),
      end: s.end.toISOString(),
      staffIds: s.staffIds,
    })),
    reason,
    nextAvailableDate,
  };
}

export function createSlotsService({ db, now = () => new Date() }: { db: Db; now?: () => Date }) {
  async function getSlots(shopId: string, query: SlotsQuery): Promise<SlotsResponse> {
    // Shop and services load in parallel; a non-public shop answers 404 even when the services are bad too.
    const [shopResult, inputsResult] = await Promise.allSettled([
      loadBookableShop(db, shopId),
      resolveBookingInputs(db, shopId, query.serviceIds, query.staffId),
    ]);
    if (shopResult.status === 'rejected') throw shopResult.reason;
    if (inputsResult.status === 'rejected') throw inputsResult.reason;
    const shop = shopResult.value;
    const { staffIds, durationMin } = inputsResult.value;
    return slotsResponse(db, { shop, date: query.date, staffIds, durationMin, now: now() });
  }

  return { getSlots };
}

export type SlotsService = ReturnType<typeof createSlotsService>;
