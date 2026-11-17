import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FormSkeleton } from '@/components/auth/form-skeleton';
import { ResetPasswordForm } from '@/components/auth/reset-password-form';
import { CenteredCard } from '@/components/layout/centered-page';

// The token is in the URL, so never send it to other sites in a Referer header.
export const metadata: Metadata = {
  title: 'Choose a new password',
  referrer: 'no-referrer',
  robots: { index: false },
};

export default function ResetPasswordPage() {
  return (
    <CenteredCard title="Choose a new password" description="Use it the next time you log in.">
      <Suspense fallback={<FormSkeleton fields={2} />}>
        <ResetPasswordForm />
      </Suspense>
    </CenteredCard>
  );
}
