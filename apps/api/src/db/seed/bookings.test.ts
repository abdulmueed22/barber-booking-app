import { formatInTimeZone } from 'date-fns-tz';
import { describe, expect, it } from 'vitest';
import {
  buildSeedBookings,
  mulberry32,
  seedReviewCreatedAt,
  shiftDate,
  type SeedBooking,
} from './bookings';
import { CUSTOMERS } from './data';
import { DEFAULT_SEED, SEED_TIMEZONE, bookingShopInputs } from './inputs';

// Tuesday 17 Nov 2026, 14:00 in Karachi.
const NOW = new Date('2026-11-17T09:00:00Z');
const shops = bookingShopInputs();
const activeCustomerCount = CUSTOMERS.filter((c) => c.isActive !== false).length;

function build(now = NOW, seed = DEFAULT_SEED): SeedBooking[] {
  return buildSeedBookings({ now, seed, activeCustomerCount, shops });
}

const local = (date: Date, pattern: string) => formatInTimeZone(date, SEED_TIMEZONE, pattern);
const minutesOfDay = (date: Date) => Number(local(date, 'H')) * 60 + Number(local(date, 'm'));
const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return h * 60 + m;
};

describe('buildSeedBookings', () => {
  const bookings = build();
  const today = local(NOW, 'yyyy-MM-dd');

  it('creates about ten bookings per approved shop', () => {
    for (const shop of shops) {
      const count = bookings.filter((b) => b.shopKey === shop.key).length;
      expect(count).toBeGreaterThanOrEqual(10);
      expect(count).toBeLessThanOrEqual(14);
    }
  });

  it("places every booking inside the shop's opening hours in Asia/Karachi", () => {
    for (const b of bookings) {
      const shop = shops.find((s) => s.key === b.shopKey)!;
      const weekday = Number(local(b.startsAt, 'i')) % 7; // ISO 1–7 (Mon–Sun) → 0 = Sunday
      const hours = shop.hours[weekday];
      expect(hours, `${b.shopKey} is closed on weekday ${weekday}`).not.toBeNull();
      expect(local(b.endsAt, 'yyyy-MM-dd')).toBe(local(b.startsAt, 'yyyy-MM-dd'));
      expect(minutesOfDay(b.startsAt)).toBeGreaterThanOrEqual(toMinutes(hours!.open));
      expect(minutesOfDay(b.endsAt)).toBeLessThanOrEqual(toMinutes(hours!.close));
    }
  });

  it('never places a booking on a closed day or during time off', () => {
    for (const b of bookings) {
      const shop = shops.find((s) => s.key === b.shopKey)!;
      const date = local(b.startsAt, 'yyyy-MM-dd');
      for (const offset of shop.closedDayOffsets) expect(date).not.toBe(shiftDate(today, offset));
      for (const off of shop.staffOffDays) {
        if (off.staffKey === b.staffKey) expect(date).not.toBe(shiftDate(today, off.dayOffset));
      }
      const member = shop.staff.find((s) => s.key === b.staffKey)!;
      expect(member.isActive).toBe(true);
      for (const service of b.services) expect(member.serviceKeys).toContain(service.key);
    }
  });

  it('produces no overlapping pending or confirmed bookings for the same staff', () => {
    const active = bookings.filter((b) => b.status === 'pending' || b.status === 'confirmed');
    for (const [i, a] of active.entries()) {
      for (const b of active.slice(i + 1)) {
        if (a.shopKey !== b.shopKey || a.staffKey !== b.staffKey) continue;
        const overlaps = a.startsAt < b.endsAt && b.startsAt < a.endsAt;
        expect(overlaps, `${a.shopKey}/${a.staffKey} double-booked`).toBe(false);
      }
    }
  });

  it('starts every booking on a 15-minute boundary', () => {
    for (const b of bookings) {
      expect(minutesOfDay(b.startsAt) % 15).toBe(0);
      expect(b.startsAt.getUTCSeconds()).toBe(0);
    }
  });

  it('puts past bookings in final statuses and future bookings in pending or confirmed', () => {
    for (const b of bookings) {
      if (b.endsAt <= NOW) expect(['completed', 'cancelled', 'no_show']).toContain(b.status);
      else expect(['pending', 'confirmed']).toContain(b.status);
    }
    const autoConfirm = new Set(shops.filter((s) => s.autoConfirm).map((s) => s.key));
    expect(bookings.some((b) => autoConfirm.has(b.shopKey) && b.status === 'pending')).toBe(false);
  });

  it('copies prices and durations consistently', () => {
    for (const b of bookings) {
      const duration = b.services.reduce((sum, s) => sum + s.durationMin, 0);
      expect(b.endsAt.getTime() - b.startsAt.getTime()).toBe(duration * 60_000);
      expect(b.totalPrice).toBe(b.services.reduce((sum, s) => sum + s.price, 0));
    }
  });

  it('gives the main demo customer 2 upcoming and 3 past completed bookings, one unreviewed', () => {
    const mine = bookings.filter((b) => b.customerIndex === 0);
    expect(mine.filter((b) => b.startsAt > NOW).length).toBeGreaterThanOrEqual(2);
    const completed = mine.filter((b) => b.status === 'completed');
    expect(completed.length).toBeGreaterThanOrEqual(3);
    expect(completed.some((b) => b.review === null)).toBe(true);
  });

  it('main demo customer has one editable and one locked review', () => {
    const ageDays = bookings
      .filter((b) => b.customerIndex === 0 && b.review)
      .map((b) => (NOW.getTime() - seedReviewCreatedAt(b, NOW).getTime()) / 86_400_000);
    expect(ageDays.some((d) => d < 7)).toBe(true);
    expect(ageDays.some((d) => d > 7)).toBe(true);
  });

  it('Fade Studio has at least four reviews, so two stay without a reply', () => {
    expect(
      bookings.filter((b) => b.shopKey === 'fade-studio' && b.review).length,
    ).toBeGreaterThanOrEqual(4);
  });

  it('only reviews completed bookings of real customers, and walk-ins have no customer', () => {
    for (const b of bookings) {
      if (b.review) {
        expect(b.status).toBe('completed');
        expect(b.isWalkIn).toBe(false);
        expect(b.review.rating).toBeGreaterThanOrEqual(1);
        expect(b.review.rating).toBeLessThanOrEqual(5);
      }
      if (b.isWalkIn) expect(b.customerIndex).toBeNull();
      else expect(b.customerIndex).toBeLessThan(activeCustomerCount);
    }
    expect(bookings.some((b) => b.isWalkIn)).toBe(true);
  });

  it('gives Fade Studio a booking today', () => {
    expect(
      bookings.some(
        (b) => b.shopKey === 'fade-studio' && local(b.startsAt, 'yyyy-MM-dd') === today,
      ),
    ).toBe(true);
  });

  it('is deterministic for the same now and seed', () => {
    expect(JSON.stringify(build())).toBe(JSON.stringify(bookings));
    expect(JSON.stringify(build(NOW, DEFAULT_SEED + 1))).not.toBe(JSON.stringify(bookings));
  });
});

describe('mulberry32', () => {
  it('returns repeatable values in [0, 1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 100; i += 1) {
      const value = a();
      expect(value).toBe(b());
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe('shiftDate', () => {
  it('crosses month and year boundaries', () => {
    expect(shiftDate('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDate('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('buildSeedBookings across dates', () => {
  it('places every planned booking whatever day and hour the seed runs', () => {
    const start = Date.UTC(2026, 0, 1, 0, 0);
    for (let day = 0; day < 370; day += 7) {
      for (const hour of [0, 6, 13, 19]) {
        const now = new Date(start + day * 86_400_000 + hour * 3_600_000 + day * 60_000);
        expect(() => build(now)).not.toThrow();
      }
    }
  }, 60_000);

  it('books two barbers today at the demo shop, one with a walk-in', () => {
    const shop = shops[0]!;
    const today = local(NOW, 'yyyy-MM-dd');
    const todays = build().filter(
      (b) => b.shopKey === shop.key && local(b.startsAt, 'yyyy-MM-dd') === today,
    );
    expect(new Set(todays.map((b) => b.staffKey)).size).toBe(2);
    expect(todays.some((b) => b.isWalkIn)).toBe(true);
  });
});
