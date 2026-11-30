import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BookingFlow, BookingFlowSkeleton } from '@/components/booking/booking-flow';

export const metadata: Metadata = { title: 'Book an appointment', robots: { index: false } };

type Params = { params: Promise<{ shopSlug: string }> };

/** Customer area (proxy.ts sends guests to log in). The flow loads the shop fresh in the browser. */
export default function BookPage({ params }: Params) {
  return (
    <div className="flex flex-1 flex-col">
      <main className="mx-auto flex w-full max-w-6xl flex-col px-4 py-6">
        <Suspense fallback={<BookingFlowSkeleton />}>
          <FlowForSlug params={params} />
        </Suspense>
      </main>
    </div>
  );
}

async function FlowForSlug({ params }: Params) {
  const { shopSlug } = await params;
  return <BookingFlow slug={shopSlug} />;
}
