'use client';

import { localParts, openStatus, type ShopClosure, type ShopHoursDay } from '@barber/shared';
import { Clock } from 'lucide-react';
import { useMinute } from '@/hooks/use-minute';
import { WEEKDAY_NAMES, formatTimeOfDay } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * "Open now · closes 8:00 pm" or "Closed · opens Mon 10:00 am". The first render uses the
 * server's flag (so hydration matches); after mount it recomputes in the shop time zone every minute.
 */
export function OpenStatus({
  hours,
  closures,
  timezone,
  serverIsOpen,
  className,
}: {
  hours: ShopHoursDay[];
  closures: ShopClosure[];
  timezone: string;
  serverIsOpen: boolean;
  className?: string;
}) {
  const now = useMinute();
  let isOpen = serverIsOpen;
  let detail: string | null = null;
  if (now !== null) {
    const status = openStatus(hours, closures, timezone, new Date(now));
    isOpen = status.isOpen;
    if (status.isOpen) {
      detail = `closes ${formatTimeOfDay(status.closesAt)}`;
    } else if (status.next) {
      const today = localParts(new Date(now), timezone).weekday;
      const day =
        status.next.weekday === today
          ? 'today'
          : (WEEKDAY_NAMES[status.next.weekday] ?? '').slice(0, 3);
      detail = `opens ${day} ${formatTimeOfDay(status.next.opensAt)}`;
    }
  }
  return (
    <p
      className={cn(
        'inline-flex items-center gap-1.5 text-sm font-medium',
        isOpen ? 'text-success-text' : 'text-muted-foreground',
        className,
      )}
    >
      <Clock aria-hidden="true" className="size-4" />
      <span>
        {isOpen ? 'Open now' : 'Closed'}
        {detail && <span className="font-normal"> · {detail}</span>}
      </span>
    </p>
  );
}
