import {
  addDaysIso,
  SLOT_STEP_MIN,
  weekdayOf,
  type BookingStatus,
  type ShopHoursDay,
  type SlotsDayReason,
} from '@barber/shared';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { rangesOverlap, type Range } from './time-off';

/**
 * Pure slot rules (ARCHITECTURE §8, spec 5.1). No database, no HTTP: callers load the data and pass it in.
 * Every instant is a UTC `Date`; shop-local wall-clock values only appear as strings with the shop's `timezone`.
 */

const MINUTE_MS = 60_000;

export type EngineInput = {
  /** Shop-local `YYYY-MM-DD`. */
  date: string;
  timezone: string;
  now: Date;
  /** Sum of the selected services. */
  durationMin: number;
  /** Opening hours, shop-local `HH:mm`. */
  hours: readonly ShopHoursDay[];
  /** Candidate staff, already filtered (active and offering every selected service). */
  staffIds: readonly string[];
  /** `staffId: null` closes the whole shop. */
  timeOff: readonly (Range & { staffId: string | null })[];
  /** Active (`pending`/`confirmed`) bookings of the candidate staff. */
  busy: readonly (Range & { staffId: string })[];
  minNoticeMin: number;
  maxDaysAhead: number;
  stepMin?: number;
};

export type EngineSlot = { start: Date; end: Date; staffIds: string[] };
export type EngineResult = { slots: EngineSlot[]; reason: SlotsDayReason | null };

export { addDaysIso, weekdayOf };

/** The shop-local calendar date of an instant. */
export function localDateOf(instant: Date, timezone: string): string {
  return formatInTimeZone(instant, timezone, 'yyyy-MM-dd');
}

/** Shop-local `[date 00:00, next day 00:00)` as UTC instants. */
export function dayRange(date: string, timezone: string): Range {
  return {
    start: fromZonedTime(`${date}T00:00:00`, timezone),
    end: fromZonedTime(`${addDaysIso(date, 1)}T00:00:00`, timezone),
  };
}

/** Opening window of a date, or null when the shop is closed that weekday. */
export function openingWindow(
  date: string,
  timezone: string,
  hours: readonly ShopHoursDay[],
): Range | null {
  const day = hours.find((h) => h.weekday === weekdayOf(date));
  if (!day || day.isClosed || !day.opensAt || !day.closesAt) return null;
  return {
    start: fromZonedTime(`${date}T${day.opensAt.slice(0, 5)}:00`, timezone),
    end: fromZonedTime(`${date}T${day.closesAt.slice(0, 5)}:00`, timezone),
  };
}

/** Rule 1: is `date` within today … today + maxDaysAhead (shop-local)? */
export function dateWindowReason(
  date: string,
  timezone: string,
  now: Date,
  maxDaysAhead: number,
): 'past_date' | 'too_far' | null {
  const today = localDateOf(now, timezone);
  if (date < today) return 'past_date';
  if (date > addDaysIso(today, maxDaysAhead)) return 'too_far';
  return null;
}

/** Free slots of one day for the candidate staff (spec 5.1 rules 1–8). */
export function generateSlots(input: EngineInput): EngineResult {
  const { date, timezone, now, durationMin, hours, staffIds, timeOff, busy } = input;
  const stepMs = (input.stepMin ?? SLOT_STEP_MIN) * MINUTE_MS;
  const durationMs = durationMin * MINUTE_MS;

  const dateReason = dateWindowReason(date, timezone, now, input.maxDaysAhead);
  if (dateReason) return { slots: [], reason: dateReason };

  const window = openingWindow(date, timezone, hours);
  if (!window) return { slots: [], reason: 'closed' };

  const shopClosures = timeOff.filter((t) => t.staffId === null);
  const earliest = now.getTime() + input.minNoticeMin * MINUTE_MS;

  const slots: EngineSlot[] = [];
  let candidates = 0;
  let blockedByClosure = 0;

  for (let t = window.start.getTime(); t + durationMs <= window.end.getTime(); t += stepMs) {
    candidates += 1;
    const range = { start: new Date(t), end: new Date(t + durationMs) };
    if (shopClosures.some((c) => rangesOverlap(c, range))) {
      blockedByClosure += 1;
      continue;
    }
    if (t < earliest) continue;
    const free = staffIds.filter(
      (staffId) =>
        !timeOff.some((o) => o.staffId === staffId && rangesOverlap(o, range)) &&
        !busy.some((b) => b.staffId === staffId && rangesOverlap(b, range)),
    );
    if (free.length > 0) slots.push({ ...range, staffIds: free });
  }

  if (slots.length > 0) return { slots, reason: null };
  if (candidates > 0 && blockedByClosure === candidates) return { slots, reason: 'time_off' };
  return { slots, reason: 'fully_booked' };
}

/**
 * Rule 4 for a single instant: is `start` on the 15-minute grid of its shop-local day, inside opening hours?
 * Used by booking creation before the full re-check.
 */
export function isOnSlotGrid(
  start: Date,
  input: { timezone: string; hours: readonly ShopHoursDay[]; stepMin?: number },
): boolean {
  const window = openingWindow(localDateOf(start, input.timezone), input.timezone, input.hours);
  if (!window) return false;
  const offset = start.getTime() - window.start.getTime();
  const stepMs = (input.stepMin ?? SLOT_STEP_MIN) * MINUTE_MS;
  return offset >= 0 && offset % stepMs === 0 && start.getTime() < window.end.getTime();
}

const TRANSITIONS: Record<BookingStatus, readonly BookingStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['completed', 'cancelled', 'no_show'],
  completed: [],
  cancelled: [],
  no_show: [],
};

/** Status flow (FR-BOOK-05). Who may make a move is checked by the calling service. */
export function canTransition(from: BookingStatus, to: BookingStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export type WalkInInput = {
  start: Date;
  end: Date;
  /** Shop-local date of `start`. */
  date: string;
  timezone: string;
  hours: readonly ShopHoursDay[];
  /** Candidate staff in pick order (active, offering every service). */
  staffIds: readonly string[];
  timeOff: readonly (Range & { staffId: string | null })[];
  busy: readonly (Range & { staffId: string })[];
};

export type WalkInCheck =
  { ok: true; staffIds: string[] } | { ok: false; reason: 'outside_hours' | 'time_off' | 'busy' };

/**
 * Walk-in rules (spec 6.4 rule 4). Unlike slots, any start works (the 5-minute rule is checked by the caller):
 * the range must fit inside opening hours and miss shop-wide time off. Returns the staff with no time off
 * and no active booking overlapping, in input order.
 */
export function checkWalkIn(input: WalkInInput): WalkInCheck {
  const range = { start: input.start, end: input.end };
  const window = openingWindow(input.date, input.timezone, input.hours);
  if (
    !window ||
    range.start.getTime() < window.start.getTime() ||
    range.end.getTime() > window.end.getTime()
  ) {
    return { ok: false, reason: 'outside_hours' };
  }
  if (input.timeOff.some((t) => t.staffId === null && rangesOverlap(t, range))) {
    return { ok: false, reason: 'time_off' };
  }
  const available = input.staffIds.filter(
    (id) => !input.timeOff.some((t) => t.staffId === id && rangesOverlap(t, range)),
  );
  if (available.length === 0) return { ok: false, reason: 'time_off' };
  const free = available.filter(
    (id) => !input.busy.some((b) => b.staffId === id && rangesOverlap(b, range)),
  );
  if (free.length === 0) return { ok: false, reason: 'busy' };
  return { ok: true, staffIds: free };
}
