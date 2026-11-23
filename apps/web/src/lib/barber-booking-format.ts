import type { BarberBooking, BookingActor } from '@barber/shared';
import { formatInTimeZone } from 'date-fns-tz';

/** Display helpers for barber bookings, always in the shop's time zone. */

/** "Ali Khan", "Walk-in · Ahmed" or "Walk-in". */
export function customerLabel(b: Pick<BarberBooking, 'customer' | 'walkInName'>): string {
  if (b.customer) return b.customer.name;
  return b.walkInName ? `Walk-in · ${b.walkInName}` : 'Walk-in';
}

/** "10:30 AM – 11:15 AM" */
export function timeRange(b: Pick<BarberBooking, 'startsAt' | 'endsAt'>, tz: string): string {
  return `${formatInTimeZone(b.startsAt, tz, 'h:mm a')} – ${formatInTimeZone(b.endsAt, tz, 'h:mm a')}`;
}

/** "Thu 21 Nov 2030" */
export function dayLabel(iso: string, tz: string): string {
  return formatInTimeZone(iso, tz, 'EEE d MMM yyyy');
}

/** "Thu 21 Nov, 10:30 AM" */
export function dayAndTime(iso: string, tz: string): string {
  return formatInTimeZone(iso, tz, 'EEE d MMM, h:mm a');
}

/** "Haircut and Beard" / "Haircut, Beard and Wash". */
export function serviceNames(b: Pick<BarberBooking, 'services'>): string {
  const names = b.services.map((s) => s.name);
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

const ACTOR_LABELS: Record<BookingActor, string> = {
  customer: 'the customer',
  barber: 'you',
  admin: 'an admin',
  system: 'the system',
};

export const cancelledByLabel = (actor: BookingActor | null) =>
  actor ? ACTOR_LABELS[actor] : 'someone';

/** Accessible name of a calendar block: "10:30 AM to 11:15 AM, Ali Khan, Haircut, Confirmed". */
export function blockLabel(b: BarberBooking, tz: string, statusLabel: string): string {
  const range = `${formatInTimeZone(b.startsAt, tz, 'h:mm a')} to ${formatInTimeZone(b.endsAt, tz, 'h:mm a')}`;
  return `${range}, ${customerLabel(b)}, ${serviceNames(b)}, ${statusLabel}`;
}

/** "Now", "In 25 min", "Today, 3:00 PM", "Tomorrow, 10:30 AM" or "Thu 21 Nov, 10:30 AM" (next customer card). */
export function relativeStart(
  b: Pick<BarberBooking, 'startsAt' | 'endsAt'>,
  now: Date,
  tz: string,
): string {
  const start = Date.parse(b.startsAt);
  const end = Date.parse(b.endsAt);
  const t = now.getTime();
  if (start <= t && t < end) return 'Now';
  const minutes = Math.round((start - t) / 60_000);
  if (minutes >= 0 && minutes < 60) return `In ${Math.max(minutes, 1)} min`;
  const day = formatInTimeZone(b.startsAt, tz, 'yyyy-MM-dd');
  const today = formatInTimeZone(now, tz, 'yyyy-MM-dd');
  const tomorrow = formatInTimeZone(new Date(t + 24 * 60 * 60_000), tz, 'yyyy-MM-dd');
  const time = formatInTimeZone(b.startsAt, tz, 'h:mm a');
  if (day === today) return `Today, ${time}`;
  if (day === tomorrow) return `Tomorrow, ${time}`;
  return dayAndTime(b.startsAt, tz);
}
