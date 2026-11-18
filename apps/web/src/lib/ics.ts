import type { BookingDetail } from '@barber/shared';

/**
 * Builds a one-event iCalendar file for a booking (RFC 5545, spec 5.5). No dependency:
 * UTC times, escaped text, lines folded at 75 octets, CRLF line ends.
 */

/** `20301107T050000Z` */
function icsTime(iso: string): string {
  return new Date(iso)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

/** Escapes backslash, semicolon, comma and newlines (RFC 5545 §3.3.11). */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

const encoder = new TextEncoder();

/** Folds a content line at 75 octets; continuation lines start with one space (RFC 5545 §3.1). */
export function foldIcsLine(line: string): string {
  const parts: string[] = [];
  let current = '';
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    const limit = parts.length === 0 ? 75 : 74; // continuation lines carry the leading space
    if (size + bytes > limit) {
      parts.push(current);
      current = '';
      size = 0;
    }
    current += char;
    size += bytes;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

export function buildIcs(booking: BookingDetail, origin: string, now = new Date()): string {
  const services = booking.services.map((s) => s.name).join(', ');
  const location = [booking.shop.address, booking.shop.city].filter(Boolean).join(', ');
  const description = [
    `Barber: ${booking.staff.name}`,
    `Booking: ${origin}/account/bookings/${booking.id}`,
  ].join('\n');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Barber Booking//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${booking.id}@barber-booking`,
    `DTSTAMP:${icsTime(now.toISOString())}`,
    `DTSTART:${icsTime(booking.startsAt)}`,
    `DTEND:${icsTime(booking.endsAt)}`,
    `SUMMARY:${escapeIcsText(`${services} at ${booking.shop.name}`)}`,
    ...(location ? [`LOCATION:${escapeIcsText(location)}`] : []),
    `DESCRIPTION:${escapeIcsText(description)}`,
    `STATUS:${booking.status === 'confirmed' ? 'CONFIRMED' : 'TENTATIVE'}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.map(foldIcsLine).join('\r\n')}\r\n`;
}

/** `booking-fade-studio-2030-01-07.ics` (date in the shop's zone). */
export function icsFileName(booking: BookingDetail): string {
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: booking.shop.timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(booking.startsAt));
  return `booking-${booking.shop.slug}-${date}.ics`;
}

/** Directions link, or null when the shop has neither a pin nor an address. No key, no script. */
export function directionsUrl(shop: BookingDetail['shop']): string | null {
  if (shop.lat !== null && shop.lng !== null) {
    return `https://www.google.com/maps/dir/?api=1&destination=${shop.lat},${shop.lng}`;
  }
  const address = [shop.address, shop.city].filter(Boolean).join(', ');
  if (!address) return null;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
}
