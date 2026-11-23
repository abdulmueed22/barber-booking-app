import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BarberPageHeader } from '@/components/barber/barber-shell';
import { BarberBookings } from '@/components/barber/bookings/barber-bookings';
import { WalkInButton } from '@/components/barber/bookings/walk-in-button';
import BookingsLoading from './loading';

export const metadata: Metadata = { title: 'Bookings' };

/** /barber/bookings (task 6.3). The list reads the URL, so it sits inside <Suspense>. */
export default function Page() {
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <BarberPageHeader
          title="Bookings"
          description="Find any booking by date, status, barber or customer."
        />
        <WalkInButton />
      </div>
      <Suspense fallback={<BookingsLoading />}>
        <BarberBookings />
      </Suspense>
    </>
  );
}
