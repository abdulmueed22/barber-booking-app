import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BarberPageHeader } from '@/components/barber/barber-shell';
import { BarberReviews, BarberReviewsSkeleton } from '@/components/barber/reviews/barber-reviews';

export const metadata: Metadata = { title: 'Reviews' };

/** /barber/reviews (task 7.3). The list reads the URL, so it sits inside <Suspense>. */
export default function Page() {
  return (
    <>
      <BarberPageHeader
        title="Reviews"
        description="Read what customers say and reply in public."
      />
      <Suspense fallback={<BarberReviewsSkeleton />}>
        <BarberReviews />
      </Suspense>
    </>
  );
}
