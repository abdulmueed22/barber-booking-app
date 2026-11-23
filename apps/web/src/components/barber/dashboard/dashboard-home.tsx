'use client';

import type { BarberBooking } from '@barber/shared';
import {
  AlertCircle,
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  Footprints,
  Hourglass,
  Phone,
  Star,
} from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { BookingStatusBadge } from '@/components/booking/booking-status-badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  customerLabel,
  dayAndTime,
  relativeStart,
  serviceNames,
  timeRange,
} from '@/lib/barber-booking-format';
import { formatLongDate } from '@/lib/booking-format';
import { useBarberDashboard } from '@/lib/queries/barber-bookings';
import { BarberPageHeader, useShop } from '../barber-shell';
import { AgendaItem } from '../calendar/agenda-list';
import { BookingActionButtons } from '../bookings/booking-action-buttons';
import { BookingSheet } from '../bookings/booking-sheet';
import { StatCard } from './stat-card';

const NOT_LIVE = 'Bookings appear here once your shop is approved.';

/** `/barber` (spec 6.5): today's numbers, the next customer and today's schedule. */
export function DashboardHome() {
  const shop = useShop();
  const tz = shop.timezone;
  const query = useBarberDashboard();
  const [openId, setOpenId] = useState<string | null>(null);
  const data = query.data;
  const live = shop.status === 'approved';

  const all = data
    ? [...data.todayBookings, ...(data.nextCustomer ? [data.nextCustomer] : [])]
    : [];
  const selected = all.find((b) => b.id === openId) ?? null;

  return (
    <>
      <BarberPageHeader
        title={`Welcome, ${shop.name}`}
        description={data ? formatLongDate(data.today) : 'Your shop at a glance.'}
      />

      {query.isPending ? (
        <div role="status" aria-label="Loading your dashboard" className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-28 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-40 rounded-xl" />
          <Skeleton className="h-56 rounded-xl" />
        </div>
      ) : query.isError && !data ? (
        <Alert variant="destructive">
          <AlertCircle aria-hidden="true" />
          <AlertDescription className="flex flex-wrap items-center gap-3">
            Your dashboard could not be loaded.
            <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : data ? (
        <>
          <section
            aria-label="This week at a glance"
            className="grid grid-cols-2 gap-3 lg:grid-cols-4"
          >
            <StatCard
              label="Today's bookings"
              value={data.counts.today}
              icon={CalendarCheck}
              href="/barber/calendar"
            />
            <StatCard
              label="Pending requests"
              value={data.counts.pendingRequests}
              icon={Hourglass}
              iconClassName="text-warning"
              href="/barber/bookings?preset=upcoming&status=pending"
            />
            <StatCard label="This week" value={data.counts.thisWeek} icon={CalendarRange} />
            <StatCard
              label="Average rating"
              value={data.rating.count > 0 ? data.rating.average.toFixed(1) : '–'}
              detail={
                data.rating.count > 0
                  ? `${data.rating.count} ${data.rating.count === 1 ? 'review' : 'reviews'}`
                  : 'No reviews yet'
              }
              icon={Star}
              iconClassName="fill-brand text-brand"
              href="/barber/reviews"
            />
          </section>

          <NextCustomerCard
            booking={data.nextCustomer}
            timezone={tz}
            live={live}
            onOpen={setOpenId}
          />

          <section
            aria-labelledby="today-heading"
            className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="today-heading" className="text-lg font-semibold">
                Today&apos;s schedule
              </h2>
              <Link
                href="/barber/calendar"
                className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none"
              >
                <CalendarDays aria-hidden="true" className="size-4" />
                Open calendar
              </Link>
            </div>
            {data.todayBookings.length === 0 ? (
              <p className="text-muted-foreground">{live ? 'No bookings today.' : NOT_LIVE}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {data.todayBookings.map((b) => (
                  <li key={b.id}>
                    <AgendaItem booking={b} timezone={tz} onOpen={setOpenId} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}

      <BookingSheet
        booking={selected}
        timezone={tz}
        onOpenChange={(open) => !open && setOpenId(null)}
      />
    </>
  );
}

function NextCustomerCard({
  booking,
  timezone,
  live,
  onOpen,
}: {
  booking: BarberBooking | null;
  timezone: string;
  live: boolean;
  onOpen: (id: string) => void;
}) {
  return (
    <section
      aria-labelledby="next-heading"
      className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-sm sm:p-5"
    >
      <h2 id="next-heading" className="text-lg font-semibold">
        Next customer
      </h2>
      {!booking ? (
        <p className="text-muted-foreground">{live ? 'No upcoming bookings.' : NOT_LIVE}</p>
      ) : (
        <>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <p className="flex items-center gap-1.5 font-heading text-xl font-semibold">
                {booking.isWalkIn && <Footprints aria-hidden="true" className="size-5" />}
                {customerLabel(booking)}
              </p>
              <p className="tabular-nums">
                <span className="font-medium text-brand">
                  {relativeStart(booking, new Date(), timezone)}
                </span>{' '}
                · {timeRange(booking, timezone)}
              </p>
              <p className="text-sm text-muted-foreground">
                {serviceNames(booking)} · {booking.staff.name}
              </p>
              {booking.customer?.phone && (
                <a
                  href={`tel:${booking.customer.phone}`}
                  className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-sm text-brand underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none"
                >
                  <Phone aria-hidden="true" className="size-4" />
                  {booking.customer.phone}
                </a>
              )}
            </div>
            <BookingStatusBadge status={booking.status} />
          </div>
          <div className="flex flex-wrap gap-2">
            <BookingActionButtons
              booking={booking}
              customerLabel={customerLabel(booking)}
              timeLabel={dayAndTime(booking.startsAt, timezone)}
            />
            <Button
              type="button"
              variant="ghost"
              className="h-11 cursor-pointer"
              onClick={() => onOpen(booking.id)}
            >
              Details
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
