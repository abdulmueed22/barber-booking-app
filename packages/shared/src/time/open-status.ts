import type { ShopHoursDay } from '../types/barber';
import type { ShopClosure } from '../types/public';

/**
 * Open/closed status of a shop at an instant, in the shop's time zone (ARCHITECTURE §7, NFR-14).
 * The SQL twin lives in the API's public repository; both run `open-status.cases.ts`.
 */
export type OpenStatus =
  | { isOpen: true; closesAt: string }
  | {
      isOpen: false;
      reason: 'closed_today' | 'before_open' | 'after_close' | 'time_off';
      next: { weekday: number; opensAt: string } | null;
    };

type LocalParts = { year: number; month: number; day: number; weekday: number; minutes: number };

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

/** Wall-clock parts of `instant` in `timeZone`. */
export function localParts(instant: Date, timeZone: string): LocalParts {
  const parts: Record<string, string> = {};
  for (const part of formatterFor(timeZone).formatToParts(instant)) parts[part.type] = part.value;
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    weekday: WEEKDAYS[parts.weekday ?? 'Sun'] ?? 0,
    minutes: (Number(parts.hour) % 24) * 60 + Number(parts.minute),
  };
}

/** Offset of `timeZone` from UTC at `instant`, in ms. */
function offsetMs(instant: Date, timeZone: string): number {
  const p = localParts(instant, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, Math.floor(p.minutes / 60), p.minutes % 60);
  return asUtc - Math.floor(instant.getTime() / 60_000) * 60_000;
}

/** The instant when the wall clock in `timeZone` shows that local date and minute of day. */
function zonedToUtc(
  year: number,
  month: number,
  day: number,
  minutes: number,
  timeZone: string,
): Date {
  const guess = Date.UTC(year, month - 1, day, 0, minutes);
  const first = guess - offsetMs(new Date(guess), timeZone);
  return new Date(guess - offsetMs(new Date(first), timeZone));
}

const toMinutes = (hhmm: string) => {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

const toHHmm = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

type Window = { start: Date; end: Date };
type Range = { start: number; end: number };

function windowFor(hours: ShopHoursDay[], base: LocalParts, offsetDays: number, timeZone: string) {
  // Noon UTC of the local date avoids any day-boundary surprise while stepping days.
  const date = new Date(Date.UTC(base.year, base.month - 1, base.day + offsetDays, 12));
  const weekday = date.getUTCDay();
  const row = hours.find((h) => h.weekday === weekday);
  if (!row || row.isClosed || !row.opensAt || !row.closesAt) return null;
  const y = date.getUTCFullYear();
  const mo = date.getUTCMonth() + 1;
  const d = date.getUTCDate();
  return {
    start: zonedToUtc(y, mo, d, toMinutes(row.opensAt), timeZone),
    end: zonedToUtc(y, mo, d, toMinutes(row.closesAt), timeZone),
  } satisfies Window;
}

const covering = (closures: Range[], t: number) => closures.find((c) => c.start <= t && t < c.end);

export function openStatus(
  hours: ShopHoursDay[],
  closures: ShopClosure[],
  timeZone: string,
  now: Date,
): OpenStatus {
  const t = now.getTime();
  const ranges: Range[] = closures.map((c) => ({
    start: new Date(c.startsAt).getTime(),
    end: new Date(c.endsAt).getTime(),
  }));
  const local = localParts(now, timeZone);
  const today = windowFor(hours, local, 0, timeZone);
  const inWindow = today !== null && today.start.getTime() <= t && t < today.end.getTime();

  if (inWindow && !covering(ranges, t)) {
    // Closes at the window end, or earlier if shop time off starts later today.
    const nextClosure = ranges
      .filter((c) => c.start > t && c.start < today.end.getTime())
      .reduce((min, c) => Math.min(min, c.start), today.end.getTime());
    return { isOpen: true, closesAt: toHHmm(localParts(new Date(nextClosure), timeZone).minutes) };
  }

  let reason: 'closed_today' | 'before_open' | 'after_close' | 'time_off';
  if (inWindow) reason = 'time_off';
  else if (today === null) reason = 'closed_today';
  else if (t < today.start.getTime()) reason = 'before_open';
  else reason = 'after_close';

  return { isOpen: false, reason, next: nextOpening(hours, ranges, local, timeZone, t) };
}

/** First instant after `t`, within 7 days, when the shop is open and not under shop time off. */
function nextOpening(
  hours: ShopHoursDay[],
  ranges: Range[],
  local: LocalParts,
  timeZone: string,
  t: number,
): { weekday: number; opensAt: string } | null {
  for (let offset = 0; offset <= 7; offset += 1) {
    const window = windowFor(hours, local, offset, timeZone);
    if (!window) continue;
    const end = window.end.getTime();
    let start = Math.max(window.start.getTime(), t);
    for (let hop = 0; hop < 50; hop += 1) {
      const closure = covering(ranges, start);
      if (!closure) break;
      start = closure.end;
    }
    if (start > t && start < end) {
      const parts = localParts(new Date(start), timeZone);
      return { weekday: parts.weekday, opensAt: toHHmm(parts.minutes) };
    }
  }
  return null;
}
