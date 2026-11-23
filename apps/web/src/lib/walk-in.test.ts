import { describe, expect, it } from 'vitest';
import { nextWalkInStart, walkInEnd, walkInStartsAt } from './walk-in';

const TZ = 'Asia/Karachi';

describe('walk-in helpers', () => {
  it('rounds up to the next 5-minute mark in the shop zone', () => {
    // 09:02 UTC = 14:02 in Karachi.
    expect(nextWalkInStart(new Date('2030-01-07T09:02:10Z'), TZ)).toEqual({
      date: '2030-01-07',
      time: '14:05',
    });
  });

  it('keeps an exact mark', () => {
    expect(nextWalkInStart(new Date('2030-01-07T09:10:00Z'), TZ).time).toBe('14:10');
  });

  it('crosses midnight into the next shop-local day', () => {
    expect(nextWalkInStart(new Date('2030-01-07T18:58:00Z'), TZ)).toEqual({
      date: '2030-01-08',
      time: '00:00',
    });
  });

  it('turns shop-local date and time into UTC', () => {
    expect(walkInStartsAt('2030-01-07', '14:05', TZ)).toBe('2030-01-07T09:05:00.000Z');
  });

  it('formats the end time', () => {
    expect(walkInEnd('2030-01-07', '15:00', 45, TZ)).toBe('3:45 PM');
  });
});
