import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BarberPageHeader } from '@/components/barber/barber-shell';
import { BookingCalendar } from '@/components/barber/calendar/booking-calendar';
import CalendarLoading from './loading';

export const metadata: Metadata = { title: 'Calendar' };

/** /barber/calendar (task 6.2). The calendar reads the URL, so it sits inside <Suspense>. */
export default function Page() {
  return (
    <>
      <BarberPageHeader title="Calendar" description="Your bookings by day or week, per barber." />
      <Suspense fallback={<CalendarLoading />}>
        <BookingCalendar />
      </Suspense>
    </>
  );
}
