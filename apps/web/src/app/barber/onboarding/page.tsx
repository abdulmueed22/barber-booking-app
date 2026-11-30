import type { Metadata } from 'next';
import { Suspense } from 'react';
import { OnboardingWizard } from '@/components/barber/onboarding/onboarding-wizard';
import { SiteHeader } from '@/components/layout/site-header';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = { title: 'Set up your shop', robots: { index: false } };

export default function OnboardingPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      {/* The wizard reads ?step= with useSearchParams, which needs a Suspense boundary. */}
      <div id="main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
        <Suspense
          fallback={
            <div className="mx-auto w-full max-w-2xl px-4 pt-8">
              <Skeleton className="h-96 w-full rounded-xl" />
            </div>
          }
        >
          <OnboardingWizard />
        </Suspense>
      </div>
    </div>
  );
}
