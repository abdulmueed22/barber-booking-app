import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BookingFlow, BookingFlowSkeleton } from '@/components/booking/booking-flow';
import { SiteHeader } from '@/components/layout/site-header';

export const metadata: Metadata = { title: 'Book an appointment', robots: { index: false } };

type Params = { params: Promise<{ shopSlug: string }> };

/** Customer area (proxy.ts sends guests to log in). The flow loads the shop fresh in the browser. */
export default function BookPage({ params }: Params) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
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
