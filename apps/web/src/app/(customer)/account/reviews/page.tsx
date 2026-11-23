import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SiteHeader } from '@/components/layout/site-header';
import { MyReviewsList, MyReviewsSkeleton } from '@/components/review/my-reviews-list';

export const metadata: Metadata = { title: 'My reviews', robots: { index: false } };

/** Customer area (proxy.ts allows customers only). Data loads on the client for this user (spec 7.2). */
export default function MyReviewsPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
        <div className="flex flex-col gap-1">
          <h1 className="font-heading text-3xl font-semibold">My reviews</h1>
          <p className="text-muted-foreground">
            You can edit a review for 7 days after posting it.
          </p>
        </div>
        <Suspense fallback={<MyReviewsSkeleton />}>
          <MyReviewsList />
        </Suspense>
      </main>
    </div>
  );
}
