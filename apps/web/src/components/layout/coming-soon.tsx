'use client';

import { USER_ROLE_LABELS } from '@barber/shared';
import { Construction } from 'lucide-react';
import { CenteredCard } from '@/components/layout/centered-page';
import { Skeleton } from '@/components/ui/skeleton';
import { useMe } from '@/lib/queries/auth';

/** Temporary landing page for a role area that a later task builds. */
export function ComingSoon({ builtIn }: { builtIn: string }) {
  const { data: user, isPending, isError } = useMe();

  return (
    <CenteredCard
      icon={<Construction aria-hidden="true" className="size-10 text-brand" />}
      title="This area is coming soon"
    >
      <div aria-live="polite" className="flex flex-col gap-2">
        {isPending && (
          <div role="status" aria-label="Loading account" className="flex flex-col gap-2">
            <Skeleton className="h-5 w-56" />
          </div>
        )}
        {user && (
          <p>
            Signed in as <span className="font-semibold">{user.name}</span> (
            {USER_ROLE_LABELS[user.role]})
          </p>
        )}
        {isError && <p className="text-muted-foreground">Could not load your account.</p>}
        <p className="text-sm text-muted-foreground">Built in task {builtIn}.</p>
      </div>
    </CenteredCard>
  );
}
