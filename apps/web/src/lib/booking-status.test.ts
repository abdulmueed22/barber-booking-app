import { describe, expect, it } from 'vitest';
import { bookingStatusLabel } from './booking-status';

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
