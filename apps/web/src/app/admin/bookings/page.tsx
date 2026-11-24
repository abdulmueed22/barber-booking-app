import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AdminPageHeader } from '@/components/admin/admin-page-header';
import { BookingList } from '@/components/admin/bookings/booking-list';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = { title: 'Bookings' };

/** Every booking on the platform, read-only (task 9.6). */
export default function AdminBookingsPage() {
  return (
    <>
      <AdminPageHeader title="Bookings" description="All bookings across every shop. Read-only." />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <BookingList />
      </Suspense>
    </>
  );
}
