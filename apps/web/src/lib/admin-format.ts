import { PLATFORM_TIMEZONE } from '@barber/shared';
import { formatInTimeZone } from 'date-fns-tz';

/** Admin display helpers. Times without a shop use the platform time zone (spec 9 shared contracts). */

/** "24 Nov 2026" */
export function adminDate(iso: string | null, tz: string = PLATFORM_TIMEZONE): string {
  return iso ? formatInTimeZone(iso, tz, 'dd MMM yyyy') : '—';
}

/** "24 Nov 2026, 3:05 PM" */
export function adminDateTime(iso: string | null, tz: string = PLATFORM_TIMEZONE): string {
  return iso ? formatInTimeZone(iso, tz, 'dd MMM yyyy, h:mm a') : '—';
}

/** Positive whole number from a URL param, or the fallback. */
export function pageParam(value: string | null, fallback = 1): number {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 ? n : fallback;
}
