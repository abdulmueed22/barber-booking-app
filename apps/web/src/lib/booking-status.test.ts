import { describe, expect, it } from 'vitest';
import { bookingStatusLabel, bookingStatusTone, isUpcoming } from './booking-status';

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

describe('isUpcoming', () => {
  const now = Date.parse('2030-01-07T05:00:00.000Z');
  it('is true only for active bookings that have not started', () => {
    expect(isUpcoming({ status: 'confirmed', startsAt: '2030-01-07T05:00:00.000Z' }, now)).toBe(
      true,
    );
    expect(isUpcoming({ status: 'pending', startsAt: '2030-01-08T05:00:00.000Z' }, now)).toBe(true);
    expect(isUpcoming({ status: 'confirmed', startsAt: '2030-01-07T04:59:00.000Z' }, now)).toBe(
      false,
    );
    expect(isUpcoming({ status: 'cancelled', startsAt: '2030-01-08T05:00:00.000Z' }, now)).toBe(
      false,
    );
  });
});
