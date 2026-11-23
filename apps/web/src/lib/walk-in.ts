import { WALK_IN_STEP_MIN } from '@barber/shared';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';

/** Pure helpers of the walk-in dialog (spec 6.4). */

const STEP_MS = WALK_IN_STEP_MIN * 60_000;

/** The next 5-minute mark at or after `now`, as shop-local date and time. */
export function nextWalkInStart(now: Date, timezone: string): { date: string; time: string } {
  const next = new Date(Math.ceil(now.getTime() / STEP_MS) * STEP_MS);
  return {
    date: formatInTimeZone(next, timezone, 'yyyy-MM-dd'),
    time: formatInTimeZone(next, timezone, 'HH:mm'),
  };
}

/** Shop-local date and `HH:mm` → ISO UTC instant for the API. */
export function walkInStartsAt(date: string, time: string, timezone: string): string {
  return fromZonedTime(`${date}T${time}:00`, timezone).toISOString();
}

/** "3:45 PM": when a walk-in starting at `date time` and lasting `durationMin` ends, shop-local. */
export function walkInEnd(date: string, time: string, durationMin: number, timezone: string) {
  const start = fromZonedTime(`${date}T${time}:00`, timezone);
  return formatInTimeZone(new Date(start.getTime() + durationMin * 60_000), timezone, 'h:mm a');
}
