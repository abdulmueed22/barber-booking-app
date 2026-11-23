import { describe, expect, it } from 'vitest';
import { makeBarberBooking } from '@/test/fixtures';
import { blockLabel, customerLabel, relativeStart, serviceNames } from './barber-booking-format';

const TZ = 'Asia/Karachi';
// The fixture runs 10:00–10:30 Karachi time on Mon 7 Jan 2030 (05:00–05:30 UTC).
const booking = makeBarberBooking();

describe('barber booking format', () => {
  it('labels customers and walk-ins', () => {
    expect(customerLabel(booking)).toBe('Ali Khan');
    expect(customerLabel({ customer: null, walkInName: 'Ahmed' })).toBe('Walk-in · Ahmed');
    expect(customerLabel({ customer: null, walkInName: null })).toBe('Walk-in');
  });

  it('joins service names', () => {
    const three = makeBarberBooking({
      services: ['Haircut', 'Beard', 'Wash'].map((name, i) => ({
        serviceId: `s${i}`,
        name,
        price: 100,
        durationMin: 15,
      })),
    });
    expect(serviceNames(three)).toBe('Haircut, Beard and Wash');
  });

  it('builds the block label', () => {
    expect(blockLabel(booking, TZ, 'Pending')).toBe(
      '10:00 AM to 10:30 AM, Ali Khan, Haircut, Pending',
    );
  });

  it('relative start: now, minutes, today, tomorrow and later', () => {
    expect(relativeStart(booking, new Date('2030-01-07T05:10:00Z'), TZ)).toBe('Now');
    expect(relativeStart(booking, new Date('2030-01-07T04:35:00Z'), TZ)).toBe('In 25 min');
    expect(relativeStart(booking, new Date('2030-01-07T02:00:00Z'), TZ)).toBe('Today, 10:00 AM');
    expect(relativeStart(booking, new Date('2030-01-06T09:00:00Z'), TZ)).toBe('Tomorrow, 10:00 AM');
    expect(relativeStart(booking, new Date('2030-01-03T09:00:00Z'), TZ)).toBe(
      'Mon 7 Jan, 10:00 AM',
    );
  });
});
