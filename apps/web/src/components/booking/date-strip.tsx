'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import type { StripDay } from '@/lib/booking-flow';
import { formatDayChip, formatLongDate } from '@/lib/booking-format';
import { cn } from '@/lib/utils';

type Props = {
  days: StripDay[];
  selected: string | null;
  onSelect: (date: string) => void;
};

/**
 * Horizontally scrollable day chips, today … today + maxDaysAhead, with week paging (spec 5 §6 Q1:
 * no date-picker dependency). Closed days are disabled and say so.
 */
export function DateStrip({ days, selected, onSelect }: Props) {
  const scroller = useRef<HTMLDivElement>(null);

  // Keep the chosen day in view, e.g. after "Next available" or a reload.
  useEffect(() => {
    if (!selected) return;
    const chip = scroller.current?.querySelector<HTMLElement>(`[data-date="${selected}"]`);
    chip?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [selected]);

  const page = (direction: 1 | -1) => {
    const el = scroller.current;
    if (!el) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    el.scrollBy({ left: direction * el.clientWidth * 0.9, behavior: reduce ? 'auto' : 'smooth' });
  };

  return (
    <div className="flex min-w-0 items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="hidden size-11 shrink-0 sm:inline-flex"
        aria-label="Earlier dates"
        onClick={() => page(-1)}
      >
        <ChevronLeft aria-hidden="true" />
      </Button>
      <div
        ref={scroller}
        role="group"
        aria-label="Choose a date"
        className="flex min-w-0 flex-1 snap-x gap-2 overflow-x-auto scroll-smooth pb-2 motion-reduce:scroll-auto"
      >
        {days.map((day, index) => {
          const chip = formatDayChip(day.date);
          const isSelected = day.date === selected;
          const showMonth = index === 0 || chip.day === '1';
          return (
            <button
              key={day.date}
              type="button"
              data-date={day.date}
              disabled={day.closed}
              aria-pressed={isSelected}
              aria-label={`${formatLongDate(day.date)}${day.closed ? ', closed' : ''}`}
              onClick={() => onSelect(day.date)}
              className={cn(
                'flex min-h-16 w-16 shrink-0 snap-start flex-col items-center justify-center rounded-lg border text-sm transition-colors duration-200 focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none motion-reduce:transition-none',
                isSelected
                  ? 'border-brand bg-brand text-brand-foreground'
                  : 'border-border bg-card',
                day.closed
                  ? 'cursor-not-allowed text-muted-foreground opacity-60'
                  : !isSelected && 'cursor-pointer hover:bg-accent',
              )}
            >
              <span className="text-xs">{chip.weekday}</span>
              <span className="text-lg font-semibold tabular-nums">{chip.day}</span>
              <span className="text-[0.7rem]">
                {day.closed ? 'Closed' : showMonth ? chip.month : ''}
              </span>
            </button>
          );
        })}
      </div>
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="hidden size-11 shrink-0 sm:inline-flex"
        aria-label="Later dates"
        onClick={() => page(1)}
      >
        <ChevronRight aria-hidden="true" />
      </Button>
    </div>
  );
}
