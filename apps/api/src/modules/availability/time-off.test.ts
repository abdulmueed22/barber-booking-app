import { describe, expect, it } from 'vitest';
import { rangesOverlap, timeOffConflicts } from './time-off';

const at = (hour: number) => new Date(Date.UTC(2026, 11, 1, hour));
const range = (start: number, end: number) => ({ start: at(start), end: at(end) });

describe('time-off rules', () => {
  it('overlap true for partial overlap', () => {
    expect(rangesOverlap(range(9, 12), range(11, 14))).toBe(true);
    expect(rangesOverlap(range(9, 18), range(10, 11))).toBe(true);
  });

  it('touching ranges do not overlap', () => {
    expect(rangesOverlap(range(9, 12), range(12, 14))).toBe(false);
  });

  it('staff entry conflicts with shop-wide', () => {
    expect(
      timeOffConflicts({ ...range(9, 12), staffId: 's1' }, { ...range(10, 11), staffId: null }),
    ).toBe(true);
  });

  it('different staff do not conflict', () => {
    expect(
      timeOffConflicts({ ...range(9, 12), staffId: 's1' }, { ...range(10, 11), staffId: 's2' }),
    ).toBe(false);
    expect(
      timeOffConflicts({ ...range(9, 12), staffId: 's1' }, { ...range(10, 11), staffId: 's1' }),
    ).toBe(true);
  });
});
