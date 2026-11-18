import { describe, expect, it } from 'vitest';
import { addDaysIso, dateInZone, weekdayOf } from './dates';

describe('booking dates', () => {
  it('adds days across month and year ends', () => {
    expect(addDaysIso('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDaysIso('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDaysIso('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('weekdayOf matches shop_hours numbering (0 = Sunday)', () => {
    expect(weekdayOf('2030-01-06')).toBe(0);
    expect(weekdayOf('2030-01-07')).toBe(1);
  });

  it('dateInZone uses the zone, not UTC', () => {
    const instant = new Date('2026-11-30T20:30:00Z');
    expect(dateInZone(instant, 'Asia/Karachi')).toBe('2026-12-01');
    expect(dateInZone(instant, 'UTC')).toBe('2026-11-30');
  });
});
