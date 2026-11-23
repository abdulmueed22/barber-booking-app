import { addDaysIso, weekdayOf, type BarberCalendarDay, type CalendarView } from '@barber/shared';
import { formatInTimeZone } from 'date-fns-tz';

/** Pure layout math of the barber calendar (spec 6.2). All minutes are shop-local minutes since midnight. */

/** One hour is 96 px, so 15 minutes are 24 px. */
export const HOUR_PX = 96;
export const PX_PER_MIN = HOUR_PX / 60;
export const CELL_MIN = 15;
const DAY_MIN = 24 * 60;
const FALLBACK = { startMin: 9 * 60, endMin: 21 * 60 };

const hhmmToMin = (value: string) => {
  const [h, m] = value.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

/** "13:05" from minutes. */
export const minToHhmm = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Shop-local date of an instant. */
export const localDate = (iso: string, tz: string) => formatInTimeZone(iso, tz, 'yyyy-MM-dd');

/** Shop-local minutes since midnight of an instant. */
export function minutesSinceMidnight(iso: string, tz: string): number {
  return Number(formatInTimeZone(iso, tz, 'H')) * 60 + Number(formatInTimeZone(iso, tz, 'm'));
}

/**
 * The part of `[startIso, endIso)` that falls on shop-local `date`, in minutes, or null when it misses the day.
 * A range that starts the day before begins at 0; one that ends the day after stops at 1440.
 */
export function minutesOnDay(
  startIso: string,
  endIso: string,
  date: string,
  tz: string,
): { startMin: number; endMin: number } | null {
  const startDate = localDate(startIso, tz);
  const endDate = localDate(endIso, tz);
  if (startDate > date || endDate < date) return null;
  const startMin = startDate < date ? 0 : minutesSinceMidnight(startIso, tz);
  const endMin = endDate > date ? DAY_MIN : minutesSinceMidnight(endIso, tz);
  return endMin > startMin ? { startMin, endMin } : null;
}

/**
 * Rows of the grid: earliest opening to latest closing over the shown days, widened to cover any booking
 * outside hours (walk-ins), on whole hours. 09:00–21:00 when every day is closed and nothing is booked.
 */
export function gridBounds(
  days: readonly BarberCalendarDay[],
  bookings: readonly { startsAt: string; endsAt: string }[],
  tz: string,
): { startMin: number; endMin: number } {
  let startMin = Infinity;
  let endMin = -Infinity;
  for (const d of days) {
    if (d.isClosed || !d.opensAt || !d.closesAt) continue;
    startMin = Math.min(startMin, hhmmToMin(d.opensAt));
    endMin = Math.max(endMin, hhmmToMin(d.closesAt));
  }
  for (const b of bookings) {
    for (const d of days) {
      const part = minutesOnDay(b.startsAt, b.endsAt, d.date, tz);
      if (!part) continue;
      startMin = Math.min(startMin, part.startMin);
      endMin = Math.max(endMin, part.endMin);
    }
  }
  if (!Number.isFinite(startMin)) return FALLBACK;
  return {
    startMin: Math.floor(startMin / 60) * 60,
    endMin: Math.min(DAY_MIN, Math.ceil(endMin / 60) * 60),
  };
}

export type LaidOut = { id: string; top: number; height: number; lane: number; lanes: number };

/**
 * Positions of the blocks in one column. Overlapping blocks (cancelled or no-show rows next to active ones,
 * or several staff in one week column) share the width in lanes. Touching blocks do not overlap.
 */
export function layoutColumn(
  items: readonly { id: string; startMin: number; endMin: number }[],
  gridStartMin: number,
  pxPerMin: number = PX_PER_MIN,
): LaidOut[] {
  const sorted = [...items].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
  const result: LaidOut[] = [];
  let cluster: { item: (typeof sorted)[number]; lane: number }[] = [];
  let clusterEnd = -Infinity;

  const flush = () => {
    const lanes = Math.max(1, ...cluster.map((c) => c.lane + 1));
    for (const { item, lane } of cluster) {
      result.push({
        id: item.id,
        top: (item.startMin - gridStartMin) * pxPerMin,
        height: Math.max((item.endMin - item.startMin) * pxPerMin, 20),
        lane,
        lanes,
      });
    }
    cluster = [];
  };

  for (const item of sorted) {
    if (item.startMin >= clusterEnd && cluster.length > 0) flush();
    const laneEnds = new Map<number, number>();
    for (const c of cluster) {
      laneEnds.set(c.lane, Math.max(laneEnds.get(c.lane) ?? -Infinity, c.item.endMin));
    }
    let lane = 0;
    while ((laneEnds.get(lane) ?? -Infinity) > item.startMin) lane += 1;
    cluster.push({ item, lane });
    clusterEnd = Math.max(clusterEnd === -Infinity ? item.endMin : clusterEnd, item.endMin);
  }
  if (cluster.length > 0) flush();
  return result;
}

/** Monday of the week that holds `date`. */
export function mondayOf(date: string): string {
  return addDaysIso(date, -((weekdayOf(date) + 6) % 7));
}

/** The seven dates of the week that holds `date`, Monday first. */
export function weekDays(date: string): string[] {
  const monday = mondayOf(date);
  return Array.from({ length: 7 }, (_, i) => addDaysIso(monday, i));
}

/** Previous or next day or week. */
export function shiftDate(date: string, view: CalendarView, direction: -1 | 1): string {
  return addDaysIso(date, direction * (view === 'week' ? 7 : 1));
}

const atNoon = (date: string) => `${date}T12:00:00Z`;
const fmt = (date: string, pattern: string) => formatInTimeZone(atNoon(date), 'UTC', pattern);

/** "Mon 7 Jan 2030" or "7 – 13 Jan 2030" / "30 Dec – 5 Jan 2030" / "30 Dec 2029 – 5 Jan 2030". */
export function rangeLabel(date: string, view: CalendarView): string {
  if (view === 'day') return fmt(date, 'EEE d MMM yyyy');
  const [from, to] = [mondayOf(date), addDaysIso(mondayOf(date), 6)];
  if (from.slice(0, 4) !== to.slice(0, 4))
    return `${fmt(from, 'd MMM yyyy')} – ${fmt(to, 'd MMM yyyy')}`;
  if (from.slice(0, 7) !== to.slice(0, 7))
    return `${fmt(from, 'd MMM')} – ${fmt(to, 'd MMM yyyy')}`;
  return `${fmt(from, 'd')} – ${fmt(to, 'd MMM yyyy')}`;
}

/** Hour marks from `startMin` to `endMin`, e.g. [600, 660, …]. */
export function hourMarks(startMin: number, endMin: number): number[] {
  const marks: number[] = [];
  for (let m = startMin; m < endMin; m += 60) marks.push(m);
  return marks;
}

/** The 15-minute cell under a pointer `y` px below the top of a column. */
export function cellAt(y: number, gridStartMin: number, pxPerMin: number = PX_PER_MIN): number {
  return gridStartMin + Math.floor(y / pxPerMin / CELL_MIN) * CELL_MIN;
}
