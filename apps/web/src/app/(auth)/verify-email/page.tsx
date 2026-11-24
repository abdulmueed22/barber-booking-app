import type { Metadata } from 'next';
import { Suspense } from 'react';
import { VerifyEmailView } from '@/components/auth/verify-email-view';
import { CenteredCard } from '@/components/layout/centered-page';
import { Skeleton } from '@/components/ui/skeleton';

// The token is in the URL, so never send it to other sites in a Referer header.
export const metadata: Metadata = {
  title: 'Verify your email',
  referrer: 'no-referrer',
  robots: { index: false },
};

export default function VerifyEmailPage() {
  return (
    <CenteredCard title="Verify your email">
      <Suspense fallback={<Skeleton className="h-32 w-full rounded-xl" />}>
        <VerifyEmailView />
      </Suspense>
    </CenteredCard>
  );
}
