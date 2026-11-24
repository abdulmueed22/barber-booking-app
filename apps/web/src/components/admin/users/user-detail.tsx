'use client';

import { USER_ROLE_LABELS } from '@barber/shared';
import { ArrowLeft, Mail, Phone } from 'lucide-react';
import Link from 'next/link';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api';
import { adminDate, adminDateTime } from '@/lib/admin-format';
import { initials } from '@/lib/format';
import { useAdminUser } from '@/lib/queries/admin';
import { LogHistory } from '../log-history';
import { ShopStatusBadge, UserStatusBadge } from '../status-badge';
import { UserStatusAction } from './user-status-action';

function BackLink() {
  return (
    <Link
      href="/admin/users"
      className="inline-flex h-11 w-fit cursor-pointer items-center gap-2 rounded-lg text-sm font-medium text-muted-foreground transition-colors duration-200 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      All users
    </Link>
  );
}

const card = 'flex flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-sm';

/** `/admin/users/[id]` (task 9.3): profile, counts, history and the status action. */
export function UserDetail({ id }: { id: string }) {
  const query = useAdminUser(id);

  if (query.isPending) {
    return (
      <>
        <BackLink />
        <div role="status" aria-label="Loading user" className="grid gap-6 lg:grid-cols-[2fr_1fr]">
          <Skeleton className="h-56 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
      </>
    );
  }
  if (query.isError) {
    const notFound = query.error instanceof ApiError && query.error.status === 404;
    return (
      <>
        <BackLink />
        <Alert variant={notFound ? 'default' : 'destructive'}>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            {notFound ? 'User not found.' : 'This user could not be loaded.'}
            {!notFound ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="cursor-pointer"
                onClick={() => void query.refetch()}
              >
                Retry
              </Button>
            ) : null}
          </AlertDescription>
        </Alert>
      </>
    );
  }

  const user = query.data;
  const stats: [string, number][] =
    user.role === 'barber'
      ? [['Upcoming shop bookings', user.stats.shopBookingsUpcoming]]
      : user.role === 'customer'
        ? [
            ['Bookings', user.stats.bookingsTotal],
            ['Upcoming', user.stats.bookingsUpcoming],
            ['Reviews', user.stats.reviews],
          ]
        : [];

  return (
    <>
      <BackLink />
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr] lg:items-start">
        <div className="flex min-w-0 flex-col gap-6">
          <section className={card}>
            <div className="flex flex-wrap items-center gap-4">
              <span
                aria-hidden="true"
                className="flex size-14 shrink-0 items-center justify-center rounded-full bg-muted font-heading text-xl font-semibold"
              >
                {initials(user.name)}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <h1 className="font-heading text-2xl font-semibold tracking-tight">{user.name}</h1>
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  <span>{USER_ROLE_LABELS[user.role]}</span>
                  <UserStatusBadge isActive={user.isActive} />
                </div>
              </div>
            </div>
            <dl className="grid gap-2 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-6">
              <dt className="text-muted-foreground">Email</dt>
              <dd className="flex items-center gap-2 break-all">
                <Mail aria-hidden="true" className="size-4 shrink-0" />
                {user.email}
                {user.emailVerified ? '' : ' (not verified)'}
              </dd>
              <dt className="text-muted-foreground">Phone</dt>
              <dd className="flex items-center gap-2 tabular-nums">
                <Phone aria-hidden="true" className="size-4 shrink-0" />
                {user.phone ?? '—'}
              </dd>
              <dt className="text-muted-foreground">Joined</dt>
              <dd className="tabular-nums">{adminDate(user.createdAt)}</dd>
              <dt className="text-muted-foreground">Last login</dt>
              <dd className="tabular-nums">{adminDateTime(user.lastLoginAt)}</dd>
              {user.shop ? (
                <>
                  <dt className="text-muted-foreground">Shop</dt>
                  <dd className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/admin/shops/${user.shop.id}`}
                      className="cursor-pointer font-medium underline-offset-4 hover:text-brand hover:underline focus-visible:rounded-sm focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      {user.shop.name}
                    </Link>
                    <ShopStatusBadge status={user.shop.status} />
                  </dd>
                </>
              ) : null}
            </dl>
          </section>
          {stats.length > 0 ? (
            <section aria-label="Activity" className={card}>
              <dl className="grid grid-cols-3 gap-2 text-center">
                {stats.map(([label, n]) => (
                  <div key={label} className="flex flex-col-reverse rounded-lg bg-muted p-3">
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="text-2xl font-semibold tabular-nums">{n}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ) : null}
        </div>
        <aside className="flex flex-col gap-6 lg:sticky lg:top-6">
          <section aria-labelledby="account-title" className={card}>
            <h2 id="account-title" className="font-heading text-lg font-semibold">
              Account
            </h2>
            <UserStatusAction user={user} />
          </section>
          <LogHistory entries={user.history} />
        </aside>
      </div>
    </>
  );
}
