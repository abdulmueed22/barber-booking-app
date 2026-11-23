import { BOOKING_STATUSES, type BookingStatus, type ShopHoursDay } from '@barber/shared';
import { fromZonedTime } from 'date-fns-tz';
import { describe, expect, it } from 'vitest';
import {
  checkWalkIn,
  addDaysIso,
  canTransition,
  generateSlots,
  isOnSlotGrid,
  weekdayOf,
  type EngineInput,
} from './slot-engine';

const TZ = 'Asia/Karachi';
const DATE = '2026-12-01';
const pk = (date: string, hhmm: string, tz = TZ) => fromZonedTime(`${date}T${hhmm}:00`, tz);

const openAllWeek = (opensAt = '10:00', closesAt = '20:00'): ShopHoursDay[] =>
  [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, isClosed: false, opensAt, closesAt }));

function input(overrides: Partial<EngineInput> = {}): EngineInput {
  return {
    date: DATE,
    timezone: TZ,
    now: pk('2026-11-30', '08:00'),
    durationMin: 30,
    hours: openAllWeek(),
    staffIds: ['s1'],
    timeOff: [],
    busy: [],
    minNoticeMin: 60,
    maxDaysAhead: 30,
    ...overrides,
  };
}

const startTimes = (result: ReturnType<typeof generateSlots>, tz = TZ) =>
  result.slots.map((s) =>
    new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(s.start),
  );

describe('generateSlots', () => {
  it('generates 15-minute starts from open to close minus duration', () => {
    const result = generateSlots(input());
    const times = startTimes(result);
    expect(times[0]).toBe('10:00');
    expect(times[1]).toBe('10:15');
    expect(times.at(-1)).toBe('19:30');
    expect(times).toHaveLength(39);
    expect(result.reason).toBeNull();
    expect(result.slots[0]!.end.getTime() - result.slots[0]!.start.getTime()).toBe(30 * 60_000);
  });

  it('anchors the grid at opensAt when the shop opens off the quarter hour', () => {
    const times = startTimes(generateSlots(input({ hours: openAllWeek('10:10', '11:00') })));
    expect(times).toEqual(['10:10', '10:25']);
  });

  it('returns closed for a closed weekday', () => {
    const hours = openAllWeek().map((h) =>
      h.weekday === weekdayOf(DATE) ? { ...h, isClosed: true, opensAt: null, closesAt: null } : h,
    );
    expect(generateSlots(input({ hours }))).toEqual({ slots: [], reason: 'closed' });
  });

  it('returns past_date for yesterday', () => {
    expect(generateSlots(input({ date: '2026-11-29' }))).toEqual({
      slots: [],
      reason: 'past_date',
    });
  });

  it('returns too_far beyond maxDaysAhead', () => {
    const date = addDaysIso('2026-11-30', 31);
    expect(generateSlots(input({ date })).reason).toBe('too_far');
  });

  it('allows the date exactly maxDaysAhead away', () => {
    const result = generateSlots(input({ date: addDaysIso('2026-11-30', 30) }));
    expect(result.slots.length).toBeGreaterThan(0);
  });

  it('shop-wide time off removes every staff', () => {
    const result = generateSlots(
      input({
        staffIds: ['s1', 's2'],
        timeOff: [{ staffId: null, start: pk(DATE, '10:00'), end: pk(DATE, '12:00') }],
      }),
    );
    expect(startTimes(result)[0]).toBe('12:00');
  });

  it('returns time_off when shop time off covers the whole day', () => {
    const result = generateSlots(
      input({
        timeOff: [{ staffId: null, start: pk(DATE, '00:00'), end: pk('2026-12-02', '00:00') }],
      }),
    );
    expect(result).toEqual({ slots: [], reason: 'time_off' });
  });

  it('time off spanning midnight blocks the morning', () => {
    const result = generateSlots(
      input({
        timeOff: [{ staffId: null, start: pk('2026-11-30', '22:00'), end: pk(DATE, '11:00') }],
      }),
    );
    expect(startTimes(result)[0]).toBe('11:00');
  });

  it('staff time off removes only that staff', () => {
    const result = generateSlots(
      input({
        staffIds: ['s1', 's2'],
        timeOff: [{ staffId: 's1', start: pk(DATE, '10:00'), end: pk(DATE, '20:00') }],
      }),
    );
    expect(result.slots).toHaveLength(39);
    expect(result.slots.every((s) => s.staffIds.join() === 's2')).toBe(true);
  });

  it('active booking blocks overlapping starts but not the start at its end', () => {
    const result = generateSlots(
      input({ busy: [{ staffId: 's1', start: pk(DATE, '11:00'), end: pk(DATE, '11:30') }] }),
    );
    const times = startTimes(result);
    expect(times).toContain('10:30');
    expect(times).not.toContain('10:45');
    expect(times).not.toContain('11:00');
    expect(times).not.toContain('11:15');
    expect(times).toContain('11:30');
  });

  it('multi-service duration (30 + 45 min) shortens the last start', () => {
    const times = startTimes(generateSlots(input({ durationMin: 75 })));
    expect(times.at(-1)).toBe('18:45');
  });

  it('duration longer than the window gives no slots', () => {
    const result = generateSlots(input({ hours: openAllWeek('10:00', '11:00'), durationMin: 90 }));
    expect(result).toEqual({ slots: [], reason: 'fully_booked' });
  });

  it('min notice removes starts before now + minNoticeMin', () => {
    const times = startTimes(
      generateSlots(
        input({ date: '2026-11-30', now: pk('2026-11-30', '12:05'), minNoticeMin: 60 }),
      ),
    );
    expect(times[0]).toBe('13:15');
  });

  it('min notice past closing time gives fully_booked today', () => {
    const result = generateSlots(
      input({ date: '2026-11-30', now: pk('2026-11-30', '19:30'), minNoticeMin: 60 }),
    );
    expect(result).toEqual({ slots: [], reason: 'fully_booked' });
  });

  it('any staff: slot kept when one of two staff is free, staffIds lists only free staff', () => {
    const result = generateSlots(
      input({
        staffIds: ['s1', 's2'],
        busy: [{ staffId: 's1', start: pk(DATE, '10:00'), end: pk(DATE, '10:30') }],
      }),
    );
    expect(result.slots[0]!.staffIds).toEqual(['s2']);
    expect(
      result.slots.find((s) => s.start.getTime() === pk(DATE, '10:30').getTime())!.staffIds,
    ).toEqual(['s1', 's2']);
  });

  it('no candidate staff gives no slots', () => {
    expect(generateSlots(input({ staffIds: [] }))).toEqual({ slots: [], reason: 'fully_booked' });
  });

  it('uses the shop time zone, not UTC, for the weekday near midnight', () => {
    // 2026-12-01 00:30 in Karachi is still 2026-11-30 in UTC. Close only the Karachi weekday.
    const hours = openAllWeek().map((h) =>
      h.weekday === weekdayOf(DATE) ? { ...h, isClosed: true, opensAt: null, closesAt: null } : h,
    );
    const result = generateSlots(input({ hours, now: pk(DATE, '00:30') }));
    expect(result.reason).toBe('closed');
  });

  it('keeps local times across a DST change (Europe/London)', () => {
    const london = 'Europe/London';
    const result = generateSlots(
      input({
        date: '2026-03-29',
        timezone: london,
        now: pk('2026-03-28', '08:00', london),
        hours: openAllWeek('09:00', '10:00'),
      }),
    );
    expect(startTimes(result, london)).toEqual(['09:00', '09:15', '09:30']);
    // BST: 09:00 local is 08:00 UTC.
    expect(result.slots[0]!.start.toISOString()).toBe('2026-03-29T08:00:00.000Z');
  });
});

describe('isOnSlotGrid', () => {
  const opts = { timezone: TZ, hours: openAllWeek() };

  it('accepts grid starts and rejects 10:07', () => {
    expect(isOnSlotGrid(pk(DATE, '10:00'), opts)).toBe(true);
    expect(isOnSlotGrid(pk(DATE, '14:45'), opts)).toBe(true);
    expect(isOnSlotGrid(pk(DATE, '10:07'), opts)).toBe(false);
  });

  it('rejects starts before opening, at closing and on closed days', () => {
    expect(isOnSlotGrid(pk(DATE, '09:45'), opts)).toBe(false);
    expect(isOnSlotGrid(pk(DATE, '20:00'), opts)).toBe(false);
    const closed = openAllWeek().map((h) => ({
      ...h,
      isClosed: true,
      opensAt: null,
      closesAt: null,
    }));
    expect(isOnSlotGrid(pk(DATE, '10:00'), { timezone: TZ, hours: closed })).toBe(false);
  });
});

describe('canTransition', () => {
  const allowed: Record<BookingStatus, BookingStatus[]> = {
    pending: ['confirmed', 'cancelled'],
    confirmed: ['completed', 'cancelled', 'no_show'],
    completed: [],
    cancelled: [],
    no_show: [],
  };

  for (const from of BOOKING_STATUSES) {
    for (const to of BOOKING_STATUSES) {
      const expected = allowed[from].includes(to);
      it(`${from} → ${to} is ${expected ? 'allowed' : 'refused'}`, () => {
        expect(canTransition(from, to)).toBe(expected);
      });
    }
  }
});

describe('checkWalkIn', () => {
  const base = {
    date: DATE,
    timezone: TZ,
    hours: openAllWeek(),
    staffIds: ['a', 'b'],
    timeOff: [],
    busy: [],
  };
  const at = (from: string, to: string) => ({ start: pk(DATE, from), end: pk(DATE, to) });

  it('accepts an off-grid 5-minute start inside hours', () => {
    expect(checkWalkIn({ ...base, ...at('14:05', '14:35') })).toEqual({
      ok: true,
      staffIds: ['a', 'b'],
    });
  });

  it('refuses a range past closing or before opening', () => {
    expect(checkWalkIn({ ...base, ...at('19:45', '20:15') })).toEqual({
      ok: false,
      reason: 'outside_hours',
    });
    expect(checkWalkIn({ ...base, ...at('09:50', '10:20') })).toEqual({
      ok: false,
      reason: 'outside_hours',
    });
  });

  it('refuses a closed weekday', () => {
    const hours = openAllWeek().map((h) => ({
      ...h,
      isClosed: true,
      opensAt: null,
      closesAt: null,
    }));
    expect(checkWalkIn({ ...base, hours, ...at('12:00', '12:30') })).toMatchObject({
      reason: 'outside_hours',
    });
  });

  it('refuses shop-wide time off', () => {
    const timeOff = [{ staffId: null, start: pk(DATE, '12:15'), end: pk(DATE, '13:00') }];
    expect(checkWalkIn({ ...base, timeOff, ...at('12:00', '12:30') })).toEqual({
      ok: false,
      reason: 'time_off',
    });
  });

  it('staff time off removes only that staff', () => {
    const timeOff = [{ staffId: 'a', start: pk(DATE, '12:00'), end: pk(DATE, '18:00') }];
    expect(checkWalkIn({ ...base, timeOff, ...at('12:00', '12:30') })).toEqual({
      ok: true,
      staffIds: ['b'],
    });
  });

  it('busy staff is not free, and all busy gives busy', () => {
    const busy = [{ staffId: 'a', start: pk(DATE, '12:00'), end: pk(DATE, '12:30') }];
    expect(checkWalkIn({ ...base, busy, ...at('12:10', '12:40') })).toEqual({
      ok: true,
      staffIds: ['b'],
    });
    expect(checkWalkIn({ ...base, staffIds: ['a'], busy, ...at('12:10', '12:40') })).toEqual({
      ok: false,
      reason: 'busy',
    });
  });

  it('a booking ending at the start does not block', () => {
    const busy = [{ staffId: 'a', start: pk(DATE, '11:30'), end: pk(DATE, '12:00') }];
    expect(checkWalkIn({ ...base, staffIds: ['a'], busy, ...at('12:00', '12:30') })).toEqual({
      ok: true,
      staffIds: ['a'],
    });
  });
});
