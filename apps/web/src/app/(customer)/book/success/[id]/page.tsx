import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BookingDetailSkeleton, BookingSuccess } from '@/components/booking/booking-success';

export const metadata: Metadata = { title: 'Booking confirmed', robots: { index: false } };

type Params = { params: Promise<{ id: string }> };

/** Customer area. The booking loads in the browser for the logged-in owner only. */
export default function BookingSuccessPage({ params }: Params) {
  return (
    <div className="flex flex-1 flex-col">
      <main className="mx-auto flex w-full max-w-xl flex-col px-4 py-8">
        <Suspense fallback={<BookingDetailSkeleton />}>
          <SuccessForId params={params} />
        </Suspense>
      </main>
    </div>
  );
}

async function SuccessForId({ params }: Params) {
  const { id } = await params;
  return <BookingSuccess id={id} />;
}
