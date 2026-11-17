import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FormSkeleton } from '@/components/auth/form-skeleton';
import { LoginForm } from '@/components/auth/login-form';
import { CenteredCard } from '@/components/layout/centered-page';

export const metadata: Metadata = { title: 'Log in' };

export default function LoginPage() {
  return (
    <CenteredCard title="Welcome back" description="Log in to book and manage your appointments">
      <Suspense fallback={<FormSkeleton fields={2} />}>
        <LoginForm />
      </Suspense>
    </CenteredCard>
  );
}
