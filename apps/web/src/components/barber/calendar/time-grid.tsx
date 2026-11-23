'use client';

import type { BarberBooking, BarberCalendarTimeOff } from '@barber/shared';
import { useEffect, useRef, type ReactNode } from 'react';
import {
  cellAt,
  hourMarks,
  layoutColumn,
  minToHhmm,
  minutesOnDay,
  PX_PER_MIN,
} from '@/lib/calendar-layout';
import { formatTimeOfDay } from '@/lib/format';
import { cn } from '@/lib/utils';
import { BookingBlock } from './booking-block';

export type GridColumn = {
  key: string;
  header: ReactNode;
  /** Shop-local date shown in this column. */
  date: string;
  /** The staff member of a day-view column; null in week view. */
  staffId: string | null;
  isClosed: boolean;
  opensAt: string | null;
  closesAt: string | null;
  bookings: BarberBooking[];
  timeOff: BarberCalendarTimeOff[];
};

const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));

/**
 * Time grid of the calendar (spec 6.2): a sticky time axis, a sticky header row and one column per staff
 * member (day) or per day (week). It scrolls inside its own box, never the page.
 */
export function TimeGrid({
  columns,
  timezone,
  bounds,
  now,
  scrollTo,
  showStaff,
  onOpen,
  onCellClick,
}: {
  columns: GridColumn[];
  timezone: string;
  bounds: { startMin: number; endMin: number };
  /** Current shop-local date and minute, for the "now" line. */
  now: { date: string; min: number };
  /** Minute to scroll to on open. */
  scrollTo: number;
  showStaff: boolean;
  onOpen: (id: string) => void;
  onCellClick?: (column: GridColumn, minute: number) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const height = (bounds.endMin - bounds.startMin) * PX_PER_MIN;

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    el.scrollTop = Math.max(0, (scrollTo - bounds.startMin) * PX_PER_MIN);
  }, [scrollTo, bounds.startMin]);

  const y = (min: number) =>
    (Math.min(Math.max(min, bounds.startMin), bounds.endMin) - bounds.startMin) * PX_PER_MIN;

  return (
    <div
      ref={scroller}
      className="max-h-[70dvh] overflow-auto rounded-xl border border-border bg-card shadow-sm motion-safe:scroll-smooth"
    >
      <div
        className="grid min-w-full"
        style={{ gridTemplateColumns: `4rem repeat(${columns.length}, minmax(11rem, 1fr))` }}
      >
        {/* Header row */}
        <div className="sticky top-0 left-0 z-40 border-b border-border bg-card" />
        {columns.map((c) => (
          <div
            key={`h-${c.key}`}
            className="sticky top-0 z-30 flex min-h-14 items-center border-b border-l border-border bg-card px-3 py-2 text-sm font-medium"
          >
            {c.header}
          </div>
        ))}

        {/* Time axis */}
        <div className="sticky left-0 z-20 border-r border-border bg-card" style={{ height }}>
          {hourMarks(bounds.startMin, bounds.endMin).map((m) => (
            <span
              key={m}
              className="absolute right-2 -translate-y-1/2 text-xs text-muted-foreground tabular-nums first:translate-y-0"
              style={{ top: y(m) }}
            >
              {formatTimeOfDay(minToHhmm(m))}
            </span>
          ))}
        </div>

        {columns.map((c) => {
          const laid = layoutColumn(
            c.bookings.flatMap((b) => {
              const part = minutesOnDay(b.startsAt, b.endsAt, c.date, timezone);
              return part ? [{ id: b.id, ...part }] : [];
            }),
            bounds.startMin,
          );
          const byId = new Map(c.bookings.map((b) => [b.id, b]));
          const openMin = c.opensAt ? toMin(c.opensAt) : null;
          const closeMin = c.closesAt ? toMin(c.closesAt) : null;
          return (
            <div
              key={c.key}
              role="group"
              aria-label={typeof c.header === 'string' ? c.header : undefined}
              className={cn('relative border-l border-border', onCellClick && 'cursor-pointer')}
              style={{ height }}
              onClick={(event) => {
                if (!onCellClick) return;
                const rect = event.currentTarget.getBoundingClientRect();
                onCellClick(c, cellAt(event.clientY - rect.top, bounds.startMin));
              }}
            >
              {hourMarks(bounds.startMin, bounds.endMin).map((m) => (
                <div
                  key={m}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 border-t border-border/60"
                  style={{ top: y(m) }}
                />
              ))}

              {/* Closed hours */}
              {c.isClosed || openMin === null || closeMin === null ? (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-start justify-center bg-muted pt-6 text-sm text-muted-foreground"
                >
                  Closed
                </div>
              ) : (
                <>
                  {openMin > bounds.startMin && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 top-0 bg-muted"
                      style={{ height: y(openMin) }}
                    />
                  )}
                  {closeMin < bounds.endMin && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 bg-muted"
                      style={{ top: y(closeMin) }}
                    />
                  )}
                </>
              )}

              {/* Time off */}
              {c.timeOff.map((t) => {
                const part = minutesOnDay(t.startsAt, t.endsAt, c.date, timezone);
                if (!part) return null;
                return (
                  <div
                    key={t.id}
                    className="pointer-events-none absolute inset-x-0 z-[5] overflow-hidden bg-[repeating-linear-gradient(135deg,var(--muted)_0_8px,var(--background)_8px_16px)] px-2 py-1 text-xs text-muted-foreground"
                    style={{ top: y(part.startMin), height: y(part.endMin) - y(part.startMin) }}
                  >
                    <span className="font-medium">Time off</span>
                    {t.reason ? ` · ${t.reason}` : ''}
                  </div>
                );
              })}

              {/* Now line */}
              {c.date === now.date && now.min >= bounds.startMin && now.min <= bounds.endMin && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 z-[15] h-0.5 bg-brand"
                  style={{ top: y(now.min) }}
                >
                  <span className="absolute -top-1 -left-1 size-2.5 rounded-full bg-brand" />
                </div>
              )}

              {laid.map((l) => (
                <BookingBlock
                  key={l.id}
                  booking={byId.get(l.id)!}
                  layout={l}
                  timezone={timezone}
                  showStaff={showStaff}
                  onOpen={onOpen}
                />
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}
