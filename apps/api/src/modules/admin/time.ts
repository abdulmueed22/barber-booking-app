import { PLATFORM_TIMEZONE } from '@barber/shared';
import { addDays } from 'date-fns';
import { fromZonedTime } from 'date-fns-tz';

/**
 * Midnight of a `YYYY-MM-DD` date in the platform time zone, as a UTC instant, optionally `plusDays` later.
 * Admin date filters are inclusive: `>= start(from)` and `< start(to, 1)`.
 */
export function platformDayStart(date: string, plusDays = 0): Date {
  const start = fromZonedTime(`${date}T00:00:00`, PLATFORM_TIMEZONE);
  return plusDays === 0 ? start : addDays(start, plusDays);
}
