import type { BookingActor, BookingStatus } from '@barber/shared';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import {
  BOOKING_NOTES,
  CANCEL_REASONS,
  REVIEW_COMMENTS,
  WALK_IN_NAMES,
  type WeeklyHours,
} from './data';

/** Small deterministic PRNG (mulberry32). Returns floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type SeedServiceInput = { key: string; name: string; durationMin: number; price: number };

export type SeedShopInput = {
  key: string;
  timezone: string;
  autoConfirm: boolean;
  hours: WeeklyHours;
  services: SeedServiceInput[];
  staff: { key: string; serviceKeys: string[]; isActive: boolean }[];
  /** Day offsets (from today, shop-local) when the whole shop is closed. */
  closedDayOffsets: number[];
  /** Day offsets when one staff member is off. */
  staffOffDays: { staffKey: string; dayOffset: number }[];
};

type PlanStatus = 'completed' | 'cancelled' | 'no_show' | 'confirmed' | 'pending';

type PlanItem = {
  dayOffset: number;
  status: PlanStatus;
  /** Index into the customer list, 'walk-in', or 'any' (random active customer). */
  customer: number | 'walk-in' | 'any';
  /** Force a review decision for completed bookings ('auto' = random). */
  review?: 'yes' | 'no' | 'auto';
  /** Pin the booking to the n-th active staff member (calendar demo); random when unset. */
  staffIndex?: number;
};

export type SeedReview = { rating: number; comment: string };

export type SeedBooking = {
  shopKey: string;
  staffKey: string;
  /** Index into the customer list; null for walk-ins. */
  customerIndex: number | null;
  isWalkIn: boolean;
  walkInName: string | null;
  startsAt: Date;
  endsAt: Date;
  status: BookingStatus;
  services: SeedServiceInput[];
  totalPrice: number;
  note: string | null;
  cancelReason: string | null;
  cancelledBy: BookingActor | null;
  cancelledAt: Date | null;
  review: SeedReview | null;
};

export type BuildSeedBookingsInput = {
  now: Date;
  seed: number;
  /** Customers 0..count-1 may be picked at random (the deactivated customer is left out). */
  activeCustomerCount: number;
  shops: SeedShopInput[];
};

const SLOT_STEP_MIN = 15;
const MAX_DAY_SHIFTS = 10;
const RATINGS = [5, 5, 5, 4, 4, 4, 3] as const;

/** The booking mix for each approved shop (shop-local day offsets from today). */
function planFor(shopIndex: number): PlanItem[] {
  const plan: PlanItem[] = [
    { dayOffset: -2, status: 'completed', customer: 'any' },
    { dayOffset: -6, status: 'completed', customer: 'any' },
    { dayOffset: -11, status: 'completed', customer: 'any' },
    { dayOffset: -17, status: 'completed', customer: 'any' },
    { dayOffset: -24, status: 'completed', customer: 'any' },
    { dayOffset: -8, status: 'cancelled', customer: 'any' },
    { dayOffset: -13, status: 'no_show', customer: 'any' },
    { dayOffset: 2, status: 'confirmed', customer: 'any' },
    { dayOffset: 4, status: 'confirmed', customer: 'any' },
    { dayOffset: 6, status: 'pending', customer: 'any' },
    { dayOffset: 9, status: 'pending', customer: 'any' },
  ];
  // The main demo customer (index 0): 2 upcoming bookings and 3 past completed ones, one unreviewed.
  // The review at shop 0 is 2 days old (still editable), the one at shop 1 is 20 days old (locked, spec 7.2).
  if (shopIndex <= 2) {
    plan[0] = {
      dayOffset: shopIndex === 1 ? -20 : -2,
      status: 'completed',
      customer: 0,
      review: shopIndex === 2 ? 'no' : 'yes',
    };
  }
  if (shopIndex <= 1) plan[7] = { dayOffset: 2, status: 'confirmed', customer: 0 };
  // A walk-in for every second shop.
  if (shopIndex % 2 === 0) plan.push({ dayOffset: -3, status: 'completed', customer: 'walk-in' });
  // The main demo barber's shop has bookings today and tomorrow (dashboard demo), and today two barbers
  // are booked, one with a walk-in, so the calendar shows both columns (Phase 6 live check).
  if (shopIndex === 0) {
    plan[10] = { dayOffset: 0, status: 'confirmed', customer: 'walk-in', staffIndex: 1 };
    plan.push({ dayOffset: 0, status: 'confirmed', customer: 'any', staffIndex: 0 });
    plan.push({ dayOffset: 1, status: 'confirmed', customer: 'any' });
  }
  return plan;
}

/** `YYYY-MM-DD` shifted by whole days (calendar arithmetic, no time zone involved). */
export function shiftDate(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

function weekdayOf(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return h * 60 + m;
}

function pick<T>(rng: () => number, items: readonly T[]): T {
  const item = items[Math.floor(rng() * items.length)];
  if (item === undefined) throw new Error('pick() from an empty list');
  return item;
}

type Busy = { start: number; end: number };

/**
 * Builds deterministic demo bookings: inside opening hours (shop time zone), on 15-minute
 * boundaries, never on closed days or during time off, and never overlapping for the same staff.
 */
/** A seed review is written 5 hours after the visit ends, never in the future. */
export function seedReviewCreatedAt(b: Pick<SeedBooking, 'endsAt'>, now: Date): Date {
  return new Date(Math.min(b.endsAt.getTime() + 5 * 60 * 60_000, now.getTime()));
}

export function buildSeedBookings(input: BuildSeedBookingsInput): SeedBooking[] {
  const rng = mulberry32(input.seed);
  const result: SeedBooking[] = [];
  const busyByStaff = new Map<string, Busy[]>();

  input.shops.forEach((shop, shopIndex) => {
    const today = formatInTimeZone(input.now, shop.timezone, 'yyyy-MM-dd');
    const activeStaff = shop.staff.filter((s) => s.isActive && s.serviceKeys.length > 0);
    if (activeStaff.length === 0) throw new Error(`Shop ${shop.key} has no active staff`);

    for (const item of planFor(shopIndex)) {
      const direction = item.dayOffset < 0 ? -1 : 1;
      let placed: Omit<SeedBooking, 'status' | 'review'> | null = null;

      for (let shift = 0; shift <= MAX_DAY_SHIFTS && !placed; shift += 1) {
        // Today's bookings never move to another day.
        if (item.dayOffset === 0 && shift > 0) break;
        const offset = item.dayOffset + direction * shift;
        if (shop.closedDayOffsets.includes(offset)) continue;
        const date = shiftDate(today, offset);
        const hours = shop.hours[weekdayOf(date)];
        if (!hours) continue;

        const staffOptions = activeStaff.filter(
          (s) => !shop.staffOffDays.some((o) => o.staffKey === s.key && o.dayOffset === offset),
        );
        if (staffOptions.length === 0) continue;
        const pinned = item.staffIndex === undefined ? undefined : activeStaff[item.staffIndex];
        if (pinned && !staffOptions.includes(pinned)) continue;
        const member = pinned ?? pick(rng, staffOptions);

        const offered = shop.services.filter((s) => member.serviceKeys.includes(s.key));
        const first = pick(rng, offered);
        const second = offered.length > 1 && rng() < 0.3 ? pick(rng, offered) : undefined;
        const chosen = second && second.key !== first.key ? [first, second] : [first];
        const duration = chosen.reduce((sum, s) => sum + s.durationMin, 0);

        const open = toMinutes(hours.open);
        const close = toMinutes(hours.close);
        const busyKey = `${shop.key}:${member.key}`;
        const busy = busyByStaff.get(busyKey) ?? [];
        const candidates: Busy[] = [];
        // Convert the opening time once per day, then step in minutes. Exact for zones without a DST
        // change during opening hours (Asia/Karachi has none) and far faster than converting each slot.
        const openUtc = fromZonedTime(`${date}T${hours.open}:00`, shop.timezone).getTime();
        for (let m = open; m + duration <= close; m += SLOT_STEP_MIN) {
          const startsAt = openUtc + (m - open) * 60_000;
          const slot = { start: startsAt, end: startsAt + duration * 60_000 };
          if (busy.some((b) => slot.start < b.end && b.start < slot.end)) continue;
          candidates.push(slot);
        }
        // For today, prefer slots that are still ahead so the dashboard shows upcoming customers.
        const ahead = candidates.filter((c) => c.start > input.now.getTime());
        const pool = item.dayOffset === 0 && ahead.length > 0 ? ahead : candidates;
        if (pool.length === 0) continue;
        const slot = pick(rng, pool);
        busy.push(slot);
        busyByStaff.set(busyKey, busy);

        const isWalkIn = item.customer === 'walk-in';
        const customerIndex =
          item.customer === 'walk-in'
            ? null
            : item.customer === 'any'
              ? Math.floor(rng() * input.activeCustomerCount)
              : item.customer;

        placed = {
          shopKey: shop.key,
          staffKey: member.key,
          customerIndex,
          isWalkIn,
          walkInName: isWalkIn ? pick(rng, WALK_IN_NAMES) : null,
          startsAt: new Date(slot.start),
          endsAt: new Date(slot.end),
          services: chosen,
          totalPrice: chosen.reduce((sum, s) => sum + s.price, 0),
          note: !isWalkIn && rng() < 0.25 ? pick(rng, BOOKING_NOTES) : null,
          cancelReason: null,
          cancelledBy: null,
          cancelledAt: null,
        };
      }

      if (!placed) throw new Error(`Could not place a seed booking for ${shop.key}`);

      const status = finalStatus(item.status, placed.endsAt, input.now, shop.autoConfirm);
      const booking: SeedBooking = { ...placed, status, review: null };
      if (status === 'cancelled') {
        const byBarber = rng() < 0.3;
        booking.cancelledBy = byBarber ? 'barber' : 'customer';
        booking.cancelReason = byBarber ? CANCEL_REASONS[1] : pick(rng, CANCEL_REASONS);
        booking.cancelledAt = new Date(placed.startsAt.getTime() - 24 * 60 * 60_000);
      }
      if (status === 'completed' && !booking.isWalkIn) {
        const decision = item.review ?? 'auto';
        const reviewed = decision === 'yes' || (decision === 'auto' && rng() < 0.75);
        if (reviewed)
          booking.review = { rating: pick(rng, RATINGS), comment: pick(rng, REVIEW_COMMENTS) };
      }
      result.push(booking);
    }
  });

  return result;
}

/** Past bookings end in a final status; future ones are pending/confirmed (auto-confirm shops confirm). */
function finalStatus(
  planned: PlanStatus,
  endsAt: Date,
  now: Date,
  autoConfirm: boolean,
): BookingStatus {
  const isPast = endsAt.getTime() <= now.getTime();
  if (isPast) return planned === 'confirmed' || planned === 'pending' ? 'completed' : planned;
  if (planned === 'pending') return autoConfirm ? 'confirmed' : 'pending';
  if (planned === 'confirmed') return 'confirmed';
  // A "past" plan item never lands in the future (offsets are negative), but stay safe.
  return 'confirmed';
}
