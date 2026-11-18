import { addDays, format, parseISO } from 'date-fns';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';

/** "05 Dec 2026, 2:30 PM" in the shop's time zone. */
export function formatShopDateTime(iso: string, timezone: string): string {
  return formatInTimeZone(iso, timezone, 'dd MMM yyyy, h:mm a');
}

/** Shop-local wall-clock date and time → UTC ISO string. */
export function shopLocalToIso(date: string, time: string, timezone: string): string {
  return fromZonedTime(`${date}T${time}:00`, timezone).toISOString();
}

/**
 * An all-day range from `startDate` to `endDate` (inclusive), in the shop's time zone:
 * 00:00 of the first day to 00:00 of the day after the last one.
 */
export function allDayRange(
  startDate: string,
  endDate: string,
  timezone: string,
): { startsAt: string; endsAt: string } {
  const dayAfter = format(addDays(parseISO(endDate), 1), 'yyyy-MM-dd');
  return {
    startsAt: shopLocalToIso(startDate, '00:00', timezone),
    endsAt: shopLocalToIso(dayAfter, '00:00', timezone),
  };
}

/** Today's date in the shop's time zone, for date input minimums. */
export function shopToday(timezone: string): string {
  return formatInTimeZone(new Date(), timezone, 'yyyy-MM-dd');
}
