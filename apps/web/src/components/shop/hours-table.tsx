'use client';

import { localParts, type ShopClosure, type ShopHoursDay } from '@barber/shared';
import { formatInTimeZone } from 'date-fns-tz';
import { CalendarOff } from 'lucide-react';
import { useMinute } from '@/hooks/use-minute';
import { WEEK_ORDER, WEEKDAY_NAMES, formatTimeOfDay } from '@/lib/format';
import { cn } from '@/lib/utils';

const DATE_TIME = 'dd MMM yyyy, h:mm a';

/** "25 Dec 2026, 10:00 AM – 8:00 PM" (same day) or two full date-times. */
export function formatClosure(closure: ShopClosure, timezone: string): string {
  const start = formatInTimeZone(closure.startsAt, timezone, DATE_TIME);
  const sameDay =
    formatInTimeZone(closure.startsAt, timezone, 'yyyy-MM-dd') ===
    formatInTimeZone(closure.endsAt, timezone, 'yyyy-MM-dd');
  const end = formatInTimeZone(closure.endsAt, timezone, sameDay ? 'h:mm a' : DATE_TIME);
  return `${start} – ${end}`;
}

/** Weekly hours, Monday first. Today is marked after mount (it depends on the visitor's clock). */
export function HoursTable({
  hours,
  closures,
  timezone,
}: {
  hours: ShopHoursDay[];
  closures: ShopClosure[];
  timezone: string;
}) {
  const now = useMinute();
  const today = now === null ? null : localParts(new Date(now), timezone).weekday;
  return (
    <div className="flex flex-col gap-4">
      <table className="w-full text-sm">
        <caption className="sr-only">Opening hours</caption>
        <tbody>
          {WEEK_ORDER.map((weekday) => {
            const row = hours.find((h) => h.weekday === weekday);
            const isToday = weekday === today;
            const open = row && !row.isClosed && row.opensAt && row.closesAt;
            return (
              <tr
                key={weekday}
                className={cn('border-b border-border last:border-0', isToday && 'font-semibold')}
              >
                <th scope="row" className="py-2 pr-4 text-left font-[inherit]">
                  {WEEKDAY_NAMES[weekday]}
                  {isToday && (
                    <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs">Today</span>
                  )}
                </th>
                <td className="py-2 text-right tabular-nums">
                  {open ? (
                    `${formatTimeOfDay(row.opensAt!)} – ${formatTimeOfDay(row.closesAt!)}`
                  ) : (
                    <span className="text-muted-foreground">Closed</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {closures.length > 0 && (
        <div className="rounded-lg bg-muted p-3 text-sm">
          <p className="flex items-center gap-2 font-semibold">
            <CalendarOff aria-hidden="true" className="size-4" />
            Upcoming closures
          </p>
          <ul className="mt-2 flex flex-col gap-1">
            {closures.map((c) => (
              <li key={c.startsAt} className="tabular-nums">
                Closed {formatClosure(c, timezone)}
                {c.reason && <span className="text-muted-foreground"> · {c.reason}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
