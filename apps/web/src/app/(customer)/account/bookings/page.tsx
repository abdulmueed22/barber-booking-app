import type { Metadata } from 'next';
import { Suspense } from 'react';
import { MyBookings, MyBookingsSkeleton } from '@/components/booking/my-bookings';

export const metadata: Metadata = { title: 'My bookings', robots: { index: false } };

/** Customer area (proxy.ts allows customers only). Data loads on the client for this user. */
export default function MyBookingsPage() {
  return (
    <div className="flex flex-1 flex-col">
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
        <h1 className="font-heading text-3xl font-semibold">My bookings</h1>
        <Suspense fallback={<MyBookingsSkeleton />}>
          <MyBookings />
        </Suspense>
      </main>
    </div>
  );
}
