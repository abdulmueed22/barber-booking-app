'use client';

import type { Slot, SlotsResponse } from '@barber/shared';
import { Globe } from 'lucide-react';
import { useSyncExternalStore, type Ref } from 'react';
import type { StripDay } from '@/lib/booking-flow';
import { differsFromBrowserZone, formatLongDate, zoneName } from '@/lib/booking-format';
import { DateStrip } from './date-strip';
import { SlotGrid } from './slot-grid';

type SlotsQuery = {
  data: SlotsResponse | undefined;
  isPending: boolean;
  isFetching: boolean;
  isError: boolean;
  refetch: () => unknown;
};

type Props = {
  days: StripDay[];
  date: string | null;
  onDate: (date: string) => void;
  timezone: string;
  query: SlotsQuery;
  selected: string | null;
  onSelect: (slot: Slot) => void;
  headingRef?: Ref<HTMLHeadingElement>;
};

const noop = () => () => {};

/** Date strip + slot grid. Used by the booking flow (5.4) and the reschedule dialog (5.6). */
export function SlotPicker({
  days,
  date,
  onDate,
  timezone,
  query,
  selected,
  onSelect,
  headingRef,
}: Props) {
  // Browser zone only exists on the client; render nothing for it on the server.
  const showZone = useSyncExternalStore(
    noop,
    () => differsFromBrowserZone(timezone),
    () => false,
  );

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <DateStrip days={days} selected={date} onSelect={onDate} />
      {showZone && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Globe aria-hidden="true" className="size-4" />
          Times are in {zoneName(timezone)}.
        </p>
      )}
      {date ? (
        <section className="flex flex-col gap-3" aria-labelledby="slot-heading">
          <h3
            id="slot-heading"
            ref={headingRef}
            tabIndex={-1}
            className="font-heading text-lg font-semibold focus-visible:outline-none"
          >
            Times on {formatLongDate(date)}
          </h3>
          <SlotGrid
            date={date}
            timezone={timezone}
            slots={query.data?.slots}
            reason={query.data?.reason ?? null}
            nextAvailableDate={query.data?.nextAvailableDate ?? null}
            loading={query.isPending}
            error={query.isError && !query.data}
            selected={selected}
            onSelect={onSelect}
            onRetry={() => void query.refetch()}
            onPickDate={onDate}
          />
        </section>
      ) : (
        <p className="text-muted-foreground">Pick a date to see free times.</p>
      )}
    </div>
  );
}
