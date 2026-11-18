import { describe, expect, it } from 'vitest';
import { makeBookingDetail } from '@/test/fixtures';
import { buildIcs, directionsUrl, escapeIcsText, foldIcsLine, icsFileName } from './ics';

const NOW = new Date('2030-01-01T09:00:00.000Z');

describe('buildIcs', () => {
  it('builds a valid VEVENT in UTC', () => {
    const ics = buildIcs(makeBookingDetail(), 'https://example.test', NOW);
    const lines = ics.split('\r\n');
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toContain('VERSION:2.0');
    expect(lines).toContain('PRODID:-//Barber Booking//EN');
    expect(lines).toContain('UID:booking-1@barber-booking');
    expect(lines).toContain('DTSTAMP:20300101T090000Z');
    expect(lines).toContain('DTSTART:20300107T050000Z');
    expect(lines).toContain('DTEND:20300107T053000Z');
    expect(lines).toContain('SUMMARY:Haircut at Fade Studio');
    expect(lines).toContain('LOCATION:12 Main Boulevard\\, Lahore');
    expect(lines).toContain('STATUS:CONFIRMED');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    // Unfold continuation lines before searching inside a long property.
    const unfolded = ics.split('\r\n ').join('');
    expect(unfolded).toContain('https://example.test/account/bookings/booking-1');
  });

  it('escapes commas, semicolons and newlines', () => {
    expect(escapeIcsText('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne');
  });

  it('folds long lines at 75 octets', () => {
    const folded = foldIcsLine(`SUMMARY:${'x'.repeat(200)}`);
    const parts = folded.split('\r\n');
    expect(parts.length).toBeGreaterThan(2);
    for (const part of parts) expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    expect(parts.slice(1).every((p) => p.startsWith(' '))).toBe(true);
    expect(parts.map((p, i) => (i === 0 ? p : p.slice(1))).join('')).toBe(
      `SUMMARY:${'x'.repeat(200)}`,
    );
  });

  it('never splits a multi-byte character', () => {
    const folded = foldIcsLine(`SUMMARY:${'é'.repeat(80)}`);
    expect(folded).not.toContain('�');
    for (const part of folded.split('\r\n'))
      expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
  });

  it('uses TENTATIVE for pending', () => {
    expect(buildIcs(makeBookingDetail({ status: 'pending' }), 'https://x.test', NOW)).toContain(
      'STATUS:TENTATIVE',
    );
  });

  it('names the file after the shop and the shop-local date', () => {
    // 2030-01-07T20:00Z is already 2030-01-08 in Karachi.
    const booking = makeBookingDetail({ startsAt: '2030-01-07T20:00:00.000Z' });
    expect(icsFileName(booking)).toBe('booking-fade-studio-2030-01-08.ics');
  });
});

describe('directionsUrl', () => {
  const shop = makeBookingDetail().shop;
  it('uses the pin, then the address, else null', () => {
    expect(directionsUrl(shop)).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=31.52,74.35',
    );
    expect(directionsUrl({ ...shop, lat: null, lng: null })).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=12%20Main%20Boulevard%2C%20Lahore',
    );
    expect(directionsUrl({ ...shop, lat: null, lng: null, address: null, city: null })).toBeNull();
  });
});
