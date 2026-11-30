'use client';

import Link from 'next/link';
import { ChangePasswordForm } from '@/components/barber/change-password-form';
import { ErrorState } from '@/components/states/error-state';
import { PageSkeleton } from '@/components/states/page-skeleton';
import { useMe } from '@/lib/queries/auth';
import { ProfileForm } from './profile-form';

function Card({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5 shadow-sm sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-heading text-xl font-semibold">{title}</h2>
        {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      </div>
      {children}
    </section>
  );
}

/** A Google-only account has no password to change: it gets the way to add one instead (spec 11.7). */
export function PasswordCard({ hasPassword }: { hasPassword: boolean }) {
  if (hasPassword) {
    return (
      <Card title="Change password" description="Other devices are logged out afterwards.">
        <ChangePasswordForm />
      </Card>
    );
  }
  return (
    <Card title="Password">
      <p className="text-muted-foreground">
        You sign in with Google, so this account has no password. To add one, use{' '}
        <Link
          href="/forgot-password"
          className="font-medium text-brand underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none"
        >
          Forgot password
        </Link>{' '}
        with your email.
      </p>
    </Card>
  );
}

/** `/account/profile` body (task 11.7). */
export function ProfileView() {
  const me = useMe();
  if (me.isPending) return <PageSkeleton variant="form" className="px-0 py-0" />;
  if (me.isError || !me.data) {
    return (
      <ErrorState description="We couldn't load your profile." onRetry={() => void me.refetch()} />
    );
  }
  return (
    <div className="flex flex-col gap-6">
      <Card title="Your details">
        <ProfileForm user={me.data} />
      </Card>
      <PasswordCard hasPassword={me.data.hasPassword} />
    </div>
  );
}
