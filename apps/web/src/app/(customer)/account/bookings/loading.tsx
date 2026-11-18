import { MyBookingsSkeleton } from '@/components/booking/my-bookings';
import { SiteHeader } from '@/components/layout/site-header';

export default function Loading() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
        <h1 className="font-heading text-3xl font-semibold">My bookings</h1>
        <MyBookingsSkeleton />
      </main>
    </div>
  );
}
