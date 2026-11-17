import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FormSkeleton } from '@/components/auth/form-skeleton';
import { RegisterForm } from '@/components/auth/register-form';
import { CenteredCard } from '@/components/layout/centered-page';

export const metadata: Metadata = { title: 'Create account' };

export default function RegisterPage() {
  return (
    <CenteredCard
      title="Create your account"
      description="Book appointments, or list your barbershop"
    >
      <Suspense fallback={<FormSkeleton fields={4} />}>
        <RegisterForm />
      </Suspense>
    </CenteredCard>
  );
}
