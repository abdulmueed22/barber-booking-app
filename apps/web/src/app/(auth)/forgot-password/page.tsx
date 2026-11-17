import type { Metadata } from 'next';
import { ForgotPasswordForm } from '@/components/auth/forgot-password-form';
import { CenteredCard } from '@/components/layout/centered-page';

export const metadata: Metadata = { title: 'Reset your password' };

export default function ForgotPasswordPage() {
  return (
    <CenteredCard
      title="Reset your password"
      description="Enter your account email and we'll send you a link."
    >
      <ForgotPasswordForm />
    </CenteredCard>
  );
}
