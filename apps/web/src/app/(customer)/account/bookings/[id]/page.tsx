import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BookingDetail } from '@/components/booking/booking-detail';
import { BookingDetailSkeleton } from '@/components/booking/booking-success';

export const metadata: Metadata = { title: 'Booking details', robots: { index: false } };

type Params = { params: Promise<{ id: string }> };

export default function BookingDetailPage({ params }: Params) {
  return (
    <div className="flex flex-1 flex-col">
      <main className="mx-auto flex w-full max-w-3xl flex-col px-4 py-8">
        <Suspense fallback={<BookingDetailSkeleton />}>
          <DetailForId params={params} />
        </Suspense>
      </main>
    </div>
  );
}

async function DetailForId({ params }: Params) {
  const { id } = await params;
  return <BookingDetail id={id} />;
}
