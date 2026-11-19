'use client';

import type { Slot, SlotsDayReason } from '@barber/shared';
import { AlertCircle, CalendarX, Check } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { partOfDay } from '@/lib/booking-flow';
import { formatLongDate, formatShortDate, formatSlotTime, localHour } from '@/lib/booking-format';
import { WEEKDAY_NAMES } from '@/lib/format';
import { cn } from '@/lib/utils';
import { weekdayOf } from '@barber/shared';

type Props = {
  date: string;
  timezone: string;
  slots: Slot[] | undefined;
  reason: SlotsDayReason | null;
  nextAvailableDate: string | null;
  loading: boolean;
  error: boolean;
  selected: string | null;
  onSelect: (slot: Slot) => void;
  onRetry: () => void;
  onPickDate: (date: string) => void;
};

/** Message for an empty day (spec 5.4 step 3). */
export function emptyDayMessage(reason: SlotsDayReason | null, date: string): string {
  switch (reason) {
    case 'closed':
      return `Closed on ${WEEKDAY_NAMES[weekdayOf(date)]}s`;
    case 'time_off':
      return 'The shop is closed on this day';
    case 'past_date':
      return 'This day has passed';
    case 'too_far':
      return 'This day is too far ahead to book';
    default:
      return 'Fully booked on this day';
  }
}

/** Slots grouped into Morning, Afternoon and Evening. Free = green outline; chosen = brand fill. */
export function SlotGrid(props: Props) {
  const { date, timezone, slots, loading, error, selected, onSelect } = props;

  if (loading) {
    return (
      <div
        role="status"
        aria-label="Loading times"
        className="grid grid-cols-3 gap-2 md:grid-cols-4 lg:grid-cols-6"
      >
        {Array.from({ length: 12 }, (_, i) => (
          <Skeleton key={i} className="h-11 rounded-lg" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertCircle aria-hidden="true" />
        <AlertTitle>We couldn&apos;t load the times.</AlertTitle>
        <AlertDescription>
          <Button variant="outline" className="mt-2 h-11 cursor-pointer" onClick={props.onRetry}>
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (!slots || slots.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border px-6 py-10 text-center">
        <CalendarX aria-hidden="true" className="size-8 text-muted-foreground" />
        <p className="font-medium">{emptyDayMessage(props.reason, date)}</p>
        {props.nextAvailableDate && (
          <Button
            type="button"
            variant="outline"
            className="h-11 cursor-pointer"
            onClick={() => props.onPickDate(props.nextAvailableDate!)}
          >
            Next available: {formatShortDate(props.nextAvailableDate)}
          </Button>
        )}
      </div>
    );
  }

  const groups = new Map<string, Slot[]>();
  for (const slot of slots) {
    const key = partOfDay(localHour(slot.start, timezone));
    groups.set(key, [...(groups.get(key) ?? []), slot]);
  }

  return (
    <div className="flex flex-col gap-5">
      {[...groups.entries()].map(([part, items]) => {
        const headingId = `slots-${part.toLowerCase()}`;
        return (
          <div key={part} role="group" aria-labelledby={headingId} className="flex flex-col gap-2">
            <h3
              id={headingId}
              className="text-sm font-semibold tracking-wide text-muted-foreground uppercase"
            >
              {part}
            </h3>
            <div className="grid grid-cols-3 gap-2 md:grid-cols-4 lg:grid-cols-6">
              {items.map((slot) => {
                const isSelected = slot.start === selected;
                const time = formatSlotTime(slot.start, timezone);
                return (
                  <button
                    key={slot.start}
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={`${time}, ${formatLongDate(date)}`}
                    onClick={() => onSelect(slot)}
                    className={cn(
                      'inline-flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-lg border text-sm font-medium tabular-nums transition-colors duration-200 focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none motion-reduce:transition-none',
                      isSelected
                        ? 'border-brand bg-brand text-brand-foreground'
                        : 'border-success bg-card text-success hover:bg-success/10 dark:text-foreground',
                    )}
                  >
                    {isSelected && <Check aria-hidden="true" className="size-4" />}
                    {time}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
