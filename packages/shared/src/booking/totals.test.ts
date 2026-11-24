import { describe, expect, it } from 'vitest';
import { formatPrice, sumServices } from './totals';

describe('sumServices', () => {
  it('adds prices in paisa without float error', () => {
    expect(
      sumServices([
        { price: 0.1, durationMin: 5 },
        { price: 0.2, durationMin: 10 },
      ]),
    ).toEqual({
      totalPrice: 0.3,
      durationMin: 15,
    });
    expect(
      sumServices([
        { price: 800, durationMin: 30 },
        { price: 1250.5, durationMin: 45 },
      ]),
    ).toEqual({ totalPrice: 2050.5, durationMin: 75 });
  });

  it('returns zero for no services', () => {
    expect(sumServices([])).toEqual({ totalPrice: 0, durationMin: 0 });
  });
});

describe('formatPrice', () => {
  it('formats PKR with grouping', () => {
    expect(formatPrice(1200)).toBe('PKR 1,200');
    expect(formatPrice(1500.5)).toBe('PKR 1,500.50');
  });
});
