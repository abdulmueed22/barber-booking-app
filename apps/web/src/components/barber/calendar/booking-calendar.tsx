'use client';

import { dateInZone, type BarberCalendar } from '@barber/shared';
import { AlertCircle, Plus } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useIsMobile } from '@/hooks/use-mobile';
import { differsFromBrowserZone, formatShortDate, zoneName } from '@/lib/booking-format';
import {
  gridBounds,
  minToHhmm,
  minutesSinceMidnight,
  shiftDate,
  weekDays,
} from '@/lib/calendar-layout';
import { initials } from '@/lib/format';
import { useBarberCalendar } from '@/lib/queries/barber-bookings';
import { useShop } from '../barber-shell';
import { BookingSheet } from '../bookings/booking-sheet';
import { WalkInDialog, type WalkInDefaults } from '../bookings/walk-in-dialog';
import { AgendaList } from './agenda-list';
import { CalendarToolbar, type CalendarState } from './calendar-toolbar';
import { TimeGrid, type GridColumn } from './time-grid';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** URL → calendar state, with defaults (spec 6.2 URL state). */
export function parseCalendarParams(params: URLSearchParams, today: string): CalendarState {
  const view = params.get('view') === 'week' ? 'week' : 'day';
  const date = params.get('date') ?? '';
  return {
    view,
    date: ISO_DATE.test(date) && !Number.isNaN(Date.parse(date)) ? date : today,
    staff: params.get('staff') || 'all',
    cancelled: params.get('cancelled') === '1',
  };
}

export function calendarQueryString(state: CalendarState, today: string): string {
  const params = new URLSearchParams();
  if (state.view !== 'day') params.set('view', state.view);
  if (state.date !== today) params.set('date', state.date);
  if (state.staff !== 'all') params.set('staff', state.staff);
  if (state.cancelled) params.set('cancelled', '1');
  return params.toString();
}

/** Shop-local "now", refreshed every minute for the now line. */
function useShopNow(timezone: string) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  return {
    date: dateInZone(now, timezone),
    min: minutesSinceMidnight(now.toISOString(), timezone),
  };
}

/** `/barber/calendar` (spec 6.2): day or week per staff member, actions in a side sheet. */
export function BookingCalendar() {
  const shop = useShop();
  const tz = shop.timezone;
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isMobile = useIsMobile(768);
  const now = useShopNow(tz);
  const today = now.date;
  const state = parseCalendarParams(new URLSearchParams(searchParams.toString()), today);
  const query = useBarberCalendar(state.date, state.view);
  const [openId, setOpenId] = useState<string | null>(null);
  const [walkIn, setWalkIn] = useState<WalkInDefaults | null>(null);
  const zoneNote = useMemo(
    () => (differsFromBrowserZone(tz) ? `Times in ${zoneName(tz)}` : null),
    [tz],
  );

  const update = (patch: Partial<CalendarState>) => {
    const qs = calendarQueryString({ ...state, ...patch }, today);
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const data = query.data;
  const dates = state.view === 'week' ? weekDays(state.date) : [state.date];
  const visible = (data?.bookings ?? []).filter(
    (b) =>
      (state.cancelled || b.status !== 'cancelled') &&
      (state.staff === 'all' || b.staff.id === state.staff),
  );
  const selected = data?.bookings.find((b) => b.id === openId) ?? null;

  const approved = shop.status === 'approved';
  const walkInButton = (
    <Button
      type="button"
      disabled={!approved}
      title={approved ? undefined : 'Available once your shop is approved'}
      className="h-11 w-full cursor-pointer bg-brand text-brand-foreground hover:bg-brand/90 sm:w-auto"
      onClick={() => setWalkIn({})}
    >
      <Plus aria-hidden="true" />
      Add walk-in
    </Button>
  );

  return (
    <div className="flex flex-col gap-4">
      <CalendarToolbar
        state={state}
        staff={data?.staff ?? []}
        zoneNote={zoneNote}
        onChange={update}
        onStep={(direction) => update({ date: shiftDate(state.date, state.view, direction) })}
        onToday={() => update({ date: today })}
        action={walkInButton}
      />

      {query.isPending ? (
        <div role="status" aria-label="Loading calendar" className="flex flex-col gap-2">
          <div className="flex gap-2">
            <Skeleton className="h-14 w-16" />
            <Skeleton className="h-14 flex-1" />
            <Skeleton className="h-14 flex-1" />
          </div>
          <Skeleton className="h-[60dvh] w-full rounded-xl" />
        </div>
      ) : query.isError && !data ? (
        <Alert variant="destructive">
          <AlertCircle aria-hidden="true" />
          <AlertDescription className="flex flex-wrap items-center gap-3">
            The calendar could not be loaded.
            <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : data ? (
        <>
          {query.isError && (
            <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              Couldn&apos;t refresh. Showing the last loaded bookings.
              <Button
                type="button"
                variant="link"
                className="h-auto cursor-pointer p-0"
                onClick={() => void query.refetch()}
              >
                Retry
              </Button>
            </p>
          )}
          {visible.length === 0 && (
            <p role="status" className="text-sm text-muted-foreground">
              {state.view === 'day'
                ? `No bookings on ${formatShortDate(state.date)}`
                : 'No bookings this week'}
            </p>
          )}
          {isMobile ? (
            <AgendaList dates={dates} bookings={visible} timezone={tz} onOpen={setOpenId} />
          ) : (
            <TimeGrid
              columns={buildColumns(data, state, visible)}
              timezone={tz}
              bounds={gridBounds(data.days, visible, tz)}
              now={now}
              scrollTo={scrollTarget(data, state.date === today || dates.includes(today), now.min)}
              showStaff={state.view === 'week' && state.staff === 'all'}
              onOpen={setOpenId}
              {...(approved && state.view === 'day'
                ? {
                    onCellClick: (column: GridColumn, minute: number) =>
                      setWalkIn({
                        staffId: column.staffId,
                        date: column.date,
                        time: minToHhmm(minute),
                      }),
                  }
                : {})}
            />
          )}
        </>
      ) : null}

      <BookingSheet
        booking={selected}
        timezone={tz}
        onOpenChange={(open) => !open && setOpenId(null)}
      />
      <WalkInDialog
        open={walkIn !== null}
        onOpenChange={(open) => !open && setWalkIn(null)}
        timezone={tz}
        defaults={walkIn ?? undefined}
      />
    </div>
  );
}

function StaffHeader({ name, isActive }: { name: string; isActive: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span
        aria-hidden="true"
        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground"
      >
        {initials(name)}
      </span>
      <span className="truncate">
        {name}
        {!isActive && <span className="text-muted-foreground"> (inactive)</span>}
      </span>
    </span>
  );
}

/** Day view: one column per staff member. Week view: one column per day. */
function buildColumns(
  data: BarberCalendar,
  state: CalendarState,
  visible: BarberCalendar['bookings'],
): GridColumn[] {
  if (state.view === 'day') {
    const day = data.days[0]!;
    return data.staff
      .filter((s) => state.staff === 'all' || s.id === state.staff)
      .map((s) => ({
        key: s.id,
        header: <StaffHeader name={s.name} isActive={s.isActive} />,
        date: day.date,
        staffId: s.id,
        isClosed: day.isClosed,
        opensAt: day.opensAt,
        closesAt: day.closesAt,
        bookings: visible.filter((b) => b.staff.id === s.id),
        timeOff: data.timeOff.filter((t) => t.staffId === null || t.staffId === s.id),
      }));
  }
  return data.days.map((day) => ({
    key: day.date,
    header: formatShortDate(day.date),
    date: day.date,
    staffId: null,
    isClosed: day.isClosed,
    opensAt: day.opensAt,
    closesAt: day.closesAt,
    bookings: visible,
    timeOff: data.timeOff.filter(
      (t) => t.staffId === null || (state.staff !== 'all' && t.staffId === state.staff),
    ),
  }));
}

/** One hour before now on today, else the first opening time. */
function scrollTarget(data: BarberCalendar, showsToday: boolean, nowMin: number): number {
  if (showsToday) return nowMin - 60;
  const open = data.days.find((d) => !d.isClosed && d.opensAt);
  return open?.opensAt ? Number(open.opensAt.slice(0, 2)) * 60 : 0;
}
