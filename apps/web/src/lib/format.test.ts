import { describe, expect, it } from 'vitest';
import { formatDuration, formatPrice, formatTimeOfDay, initials } from './format';

describe('format helpers', () => {
  it('formats prices in PKR with grouping', () => {
    expect(formatPrice(1200)).toBe('PKR 1,200');
    expect(formatPrice(1200.5)).toBe('PKR 1,200.50');
  });

  it('formats durations', () => {
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(60)).toBe('1 h');
    expect(formatDuration(75)).toBe('1 h 15 min');
  });

  it('formats times of day', () => {
    expect(formatTimeOfDay('09:30')).toBe('9:30 am');
    expect(formatTimeOfDay('00:00')).toBe('12:00 am');
    expect(formatTimeOfDay('20:05')).toBe('8:05 pm');
  });

  it('builds initials', () => {
    expect(initials('Royal  Cuts studio')).toBe('RC');
  });
});
