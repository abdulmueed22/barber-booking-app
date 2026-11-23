import { describe, expect, it } from 'vitest';
import {
  barberBookingsQuerySchema,
  barberCalendarQuerySchema,
  barberCancelSchema,
  createWalkInSchema,
} from './barber-booking';

const ID = '7f1c2a54-6c1e-4b8e-9a51-0b6f2d3c4e5f';

describe('barberBookingsQuerySchema', () => {
  it('applies defaults and splits statuses', () => {
    expect(barberBookingsQuerySchema.parse({ status: 'pending,confirmed' })).toEqual({
      status: ['pending', 'confirmed'],
      sort: 'starts_at',
      page: 1,
      limit: 20,
    });
  });

  it('rejects to before from, more than a year, unknown status, duplicates and a short q', () => {
    for (const query of [
      { from: '2030-01-08', to: '2030-01-07' },
      { from: '2030-01-01', to: '2031-01-03' },
      { status: 'done' },
      { status: 'pending,pending' },
      { q: ' a ' },
      { extra: '1' },
    ]) {
      expect(barberBookingsQuerySchema.safeParse(query).success).toBe(false);
    }
  });

  it('accepts one day and exactly one year', () => {
    expect(
      barberBookingsQuerySchema.safeParse({ from: '2030-01-07', to: '2030-01-07' }).success,
    ).toBe(true);
    expect(
      barberBookingsQuerySchema.safeParse({ from: '2030-01-01', to: '2031-01-02' }).success,
    ).toBe(true);
  });
});

describe('barberCalendarQuerySchema', () => {
  it('defaults to the day view', () => {
    expect(barberCalendarQuerySchema.parse({ date: '2030-01-07' })).toEqual({
      date: '2030-01-07',
      view: 'day',
    });
  });
});

describe('barberCancelSchema', () => {
  it('trims and needs at least 3 characters', () => {
    expect(barberCancelSchema.parse({ reason: '  Ill  ' })).toEqual({ reason: 'Ill' });
    expect(barberCancelSchema.safeParse({ reason: ' ab ' }).success).toBe(false);
    expect(barberCancelSchema.safeParse({}).success).toBe(false);
  });
});

describe('createWalkInSchema', () => {
  it('defaults staffId to null', () => {
    const parsed = createWalkInSchema.parse({
      serviceIds: [ID],
      startsAt: '2030-01-07T10:05:00+05:00',
      walkInName: '  Ahmed ',
    });
    expect(parsed).toMatchObject({ staffId: null, walkInName: 'Ahmed' });
  });
});

describe('createWalkInSchema rejections', () => {
  const ok = { serviceIds: [ID], startsAt: '2030-01-07T10:05:00+05:00' };
  it('rejects empty or duplicate services, unknown keys, bad times and long names', () => {
    for (const body of [
      { ...ok, serviceIds: [] },
      { ...ok, serviceIds: [ID, ID] },
      { ...ok, extra: 1 },
      { ...ok, startsAt: 'tomorrow' },
      { ...ok, staffId: 'nope' },
      { ...ok, walkInName: 'x'.repeat(101) },
      { ...ok, note: 'x'.repeat(501) },
    ]) {
      expect(createWalkInSchema.safeParse(body).success).toBe(false);
    }
  });
});

describe('barberCalendarQuerySchema rejections', () => {
  it('rejects a bad date and an unknown view', () => {
    for (const query of [{ date: '2030-13-01' }, { date: '2030-01-07', view: 'month' }, {}]) {
      expect(barberCalendarQuerySchema.safeParse(query).success).toBe(false);
    }
  });
});
