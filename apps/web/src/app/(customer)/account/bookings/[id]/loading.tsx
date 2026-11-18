import { BookingDetailSkeleton } from '@/components/booking/booking-success';
import { SiteHeader } from '@/components/layout/site-header';

export default function Loading() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-col px-4 py-8">
        <BookingDetailSkeleton />
      </main>
    </div>
  );
}
