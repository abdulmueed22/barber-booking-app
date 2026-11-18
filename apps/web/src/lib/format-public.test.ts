import { describe, expect, it } from 'vitest';
import { formatDistance, formatPlace, formatRating } from './format';

describe('public format helpers', () => {
  it('formatRating shows New for zero reviews', () => {
    expect(formatRating(0, 0)).toBe('New');
    expect(formatRating(4.567, 12)).toBe('4.6');
  });

  it('formatDistance uses metres below 1 km', () => {
    expect(formatDistance(0.853)).toBe('850 m');
    expect(formatDistance(0.001)).toBe('10 m');
    expect(formatDistance(2.44)).toBe('2.4 km');
    expect(formatDistance(12.6)).toBe('13 km');
  });

  it('formatPlace joins area and city', () => {
    expect(formatPlace('Gulberg', 'Lahore')).toBe('Gulberg, Lahore');
    expect(formatPlace(null, 'Lahore')).toBe('Lahore');
    expect(formatPlace(null, null)).toBe('');
  });
});
