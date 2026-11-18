import { describe, expect, it } from 'vitest';
import { createTimeOffSchema, putShopHoursSchema, shopHoursDaySchema } from './availability';

const week = () =>
  [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
    weekday,
    isClosed: false,
    opensAt: '10:00',
    closesAt: '20:00',
  }));

describe('shop hours schemas', () => {
  it('rejects closesAt before opensAt', () => {
    const result = shopHoursDaySchema.safeParse({
      weekday: 1,
      isClosed: false,
      opensAt: '18:00',
      closesAt: '09:00',
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe('Closing time must be after opening time');
  });

  it('closed day must have null times', () => {
    expect(
      shopHoursDaySchema.safeParse({
        weekday: 0,
        isClosed: true,
        opensAt: '10:00',
        closesAt: '20:00',
      }).success,
    ).toBe(false);
    expect(
      shopHoursDaySchema.safeParse({ weekday: 0, isClosed: true, opensAt: null, closesAt: null })
        .success,
    ).toBe(true);
  });

  it('requires each weekday once', () => {
    const hours = week();
    hours[6] = { ...hours[6]!, weekday: 3 };
    expect(putShopHoursSchema.safeParse({ hours }).success).toBe(false);
    expect(putShopHoursSchema.safeParse({ hours: week() }).success).toBe(true);
  });

  it('rejects 6 days', () => {
    expect(putShopHoursSchema.safeParse({ hours: week().slice(0, 6) }).success).toBe(false);
  });
});

describe('createTimeOffSchema', () => {
  it('rejects time off longer than 90 days', () => {
    const result = createTimeOffSchema.safeParse({
      startsAt: '2026-12-01T00:00:00+05:00',
      endsAt: '2027-03-15T00:00:00+05:00',
    });
    expect(result.success).toBe(false);
  });

  it('rejects end before start and defaults staffId to null', () => {
    expect(
      createTimeOffSchema.safeParse({
        startsAt: '2026-12-02T00:00:00+05:00',
        endsAt: '2026-12-01T00:00:00+05:00',
      }).success,
    ).toBe(false);
    const ok = createTimeOffSchema.parse({
      startsAt: '2026-12-01T00:00:00+05:00',
      endsAt: '2026-12-02T00:00:00+05:00',
    });
    expect(ok.staffId).toBeNull();
  });
});
