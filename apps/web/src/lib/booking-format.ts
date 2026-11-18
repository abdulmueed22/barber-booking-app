import { formatInTimeZone } from 'date-fns-tz';

/** Booking dates and times, always in the shop's time zone (ARCHITECTURE §12, NFR-14). */

/** "10:30 AM" */
export function formatSlotTime(iso: string, timezone: string): string {
  return formatInTimeZone(iso, timezone, 'h:mm a');
}

/** "20 Nov 2026, 10:30 AM" (ARCHITECTURE §12 format `DD MMM YYYY, h:mm a`). */
export function formatDateTime(iso: string, timezone: string): string {
  return formatInTimeZone(iso, timezone, 'dd MMM yyyy, h:mm a');
}

/** Calendar dates carry no zone; format them at UTC noon so no zone can shift the day. */
const atNoon = (date: string) => `${date}T12:00:00Z`;

/** "Thursday 20 November" */
export function formatLongDate(date: string): string {
  return formatInTimeZone(atNoon(date), 'UTC', 'EEEE d MMMM');
}

/** "Thu 20 Nov" */
export function formatShortDate(date: string): string {
  return formatInTimeZone(atNoon(date), 'UTC', 'EEE d MMM');
}

/** Pieces of a date-strip chip: "Thu", "20", "Nov". */
export function formatDayChip(date: string): { weekday: string; day: string; month: string } {
  return {
    weekday: formatInTimeZone(atNoon(date), 'UTC', 'EEE'),
    day: formatInTimeZone(atNoon(date), 'UTC', 'd'),
    month: formatInTimeZone(atNoon(date), 'UTC', 'MMM'),
  };
}

/** Shop-local hour of an instant (0–23). */
export function localHour(iso: string, timezone: string): number {
  return Number(formatInTimeZone(iso, timezone, 'H'));
}

/** Long zone name for the "times are in …" note, e.g. "Pakistan Standard Time". */
export function zoneName(timezone: string, at = new Date()): string {
  const part = new Intl.DateTimeFormat('en', { timeZone: timezone, timeZoneName: 'long' })
    .formatToParts(at)
    .find((p) => p.type === 'timeZoneName');
  return part?.value ?? timezone;
}

/** True when the browser's zone gives different wall-clock times than the shop's. */
export function differsFromBrowserZone(timezone: string, at = new Date()): boolean {
  const browser = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (browser === timezone) return false;
  return formatInTimeZone(at, timezone, 'HH:mm') !== formatInTimeZone(at, browser, 'HH:mm');
}
