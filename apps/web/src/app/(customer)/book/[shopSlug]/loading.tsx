import { BookingFlowSkeleton } from '@/components/booking/booking-flow';
import { SiteHeader } from '@/components/layout/site-header';

export default function Loading() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-6xl flex-col px-4 py-6">
        <BookingFlowSkeleton />
      </main>
    </div>
  );
}
