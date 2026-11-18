import { describe, expect, it } from 'vitest';
import { bookingStatusLabel, bookingStatusTone } from './booking-status';

describe('bookingStatusLabel', () => {
  it('bookingStatusLabel returns No-show for no_show', () => {
    expect(bookingStatusLabel('no_show')).toBe('No-show');
  });

  it('labels every other status', () => {
    expect(bookingStatusLabel('pending')).toBe('Pending');
    expect(bookingStatusLabel('confirmed')).toBe('Confirmed');
    expect(bookingStatusLabel('completed')).toBe('Completed');
    expect(bookingStatusLabel('cancelled')).toBe('Cancelled');
  });
});

describe('bookingStatusTone', () => {
  it('maps each status to its token colour', () => {
    expect(bookingStatusTone('pending')).toContain('bg-warning');
    expect(bookingStatusTone('confirmed')).toContain('bg-info');
    expect(bookingStatusTone('completed')).toContain('bg-success');
    expect(bookingStatusTone('cancelled')).toContain('bg-cancelled');
    expect(bookingStatusTone('no_show')).toContain('bg-destructive');
  });
});
