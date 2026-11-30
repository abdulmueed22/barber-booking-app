'use client';

import { ArrowLeft, Mail, MapPin, Phone, TriangleAlert } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ShopMap } from '@/components/map/shop-map';
import { HoursTable } from '@/components/shop/hours-table';
import { RatingStars } from '@/components/shop/rating-stars';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api';
import { adminDate } from '@/lib/admin-format';
import { cloudinaryImageUrl } from '@/lib/cloudinary';
import { formatDuration, formatPrice, initials } from '@/lib/format';
import { useAdminShop } from '@/lib/queries/admin';
import { cn } from '@/lib/utils';
import { LogHistory } from '../log-history';
import { ShopStatusBadge, UserStatusBadge } from '../status-badge';
import { ShopActions } from './shop-actions';

function Card({
  title,
  children,
  className,
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const id = `shop-${title.toLowerCase().replace(/[^a-z]+/g, '-')}`;
  return (
    <section
      aria-labelledby={id}
      className={cn(
        'flex flex-col gap-3 rounded-xl border border-border bg-card p-5 shadow-sm',
        className,
      )}
    >
      <h2 id={id} className="font-heading text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

const Missing = () => <span className="font-medium text-warning-text">Missing</span>;

function BackLink() {
  return (
    <Link
      href="/admin/shops"
      className="inline-flex h-11 w-fit cursor-pointer items-center gap-2 rounded-lg text-sm font-medium text-muted-foreground transition-colors duration-200 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      <ArrowLeft aria-hidden="true" className="size-4" />
      All shops
    </Link>
  );
}

function ReviewSkeleton() {
  return (
    <div role="status" aria-label="Loading shop" className="grid gap-6 lg:grid-cols-[2fr_1fr]">
      <div className="flex flex-col gap-6">
        <Skeleton className="h-48 w-full rounded-xl" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
      <Skeleton className="h-48 w-full rounded-xl" />
    </div>
  );
}

/** `/admin/shops/[id]` (task 9.2): everything about the shop, with the action card beside it. */
export function ShopReview({ id }: { id: string }) {
  const query = useAdminShop(id);

  if (query.isPending) {
    return (
      <>
        <BackLink />
        <ReviewSkeleton />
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
            {notFound ? 'Shop not found.' : 'This shop could not be loaded.'}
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

  const shop = query.data;
  const place = [shop.area, shop.city].filter(Boolean).join(', ');

  return (
    <>
      <BackLink />
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr] lg:items-start">
        <div className="flex min-w-0 flex-col gap-6">
          <section className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
            <div className="relative aspect-[3/1] bg-muted">
              {shop.coverUrl ? (
                <Image
                  src={cloudinaryImageUrl(shop.coverUrl, 1200)}
                  alt={`${shop.name} cover photo`}
                  fill
                  sizes="(min-width: 1024px) 800px, 100vw"
                  className="object-cover"
                />
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-4 p-5">
              <div className="relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted font-heading text-xl font-semibold">
                {shop.logoUrl ? (
                  <Image
                    src={cloudinaryImageUrl(shop.logoUrl, 160)}
                    alt={`${shop.name} logo`}
                    fill
                    sizes="64px"
                    className="object-cover"
                  />
                ) : (
                  <span aria-hidden="true">{initials(shop.name)}</span>
                )}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <h1 className="font-heading text-2xl font-semibold tracking-tight">{shop.name}</h1>
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  <ShopStatusBadge status={shop.status} />
                  {shop.status === 'approved' ? (
                    <RatingStars avg={shop.avgRating} count={shop.reviewCount} />
                  ) : null}
                  <span>Submitted {adminDate(shop.submittedAt)}</span>
                </div>
              </div>
            </div>
          </section>

          {!shop.owner.isActive ? (
            <Alert>
              <TriangleAlert aria-hidden="true" />
              <AlertDescription>
                Owner deactivated. The shop stays hidden from customers until the owner&apos;s
                account is reactivated.
              </AlertDescription>
            </Alert>
          ) : null}

          <Card title="About">
            <p className="whitespace-pre-line">
              {shop.description ?? <span className="text-muted-foreground">No description.</span>}
            </p>
            <dl className="grid gap-2 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-6">
              <dt className="text-muted-foreground">Phone</dt>
              <dd className="tabular-nums">{shop.phone ?? <Missing />}</dd>
              <dt className="text-muted-foreground">Address</dt>
              <dd>{shop.address ? `${shop.address}${place ? `, ${place}` : ''}` : <Missing />}</dd>
              <dt className="text-muted-foreground">City</dt>
              <dd>{shop.city ?? <Missing />}</dd>
              <dt className="text-muted-foreground">Booking rules</dt>
              <dd>
                {shop.autoConfirm ? 'Auto-confirm' : 'Manual confirm'} · {shop.minNoticeMin} min
                notice · up to {shop.maxDaysAhead} days ahead
              </dd>
            </dl>
            {shop.lat !== null && shop.lng !== null ? (
              <ShopMap lat={shop.lat} lng={shop.lng} name={shop.name} />
            ) : (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <MapPin aria-hidden="true" className="size-4" /> No map pin
              </p>
            )}
          </Card>

          <Card title="Services">
            {shop.services.length === 0 ? (
              <p className="text-sm text-muted-foreground">No services yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {shop.services.map((s) => (
                  <li
                    key={s.id}
                    className={cn(
                      'flex flex-wrap items-center justify-between gap-2 py-2 text-sm',
                      !s.isActive && 'text-muted-foreground',
                    )}
                  >
                    <span className="flex flex-col">
                      <span className="font-medium">
                        {s.name}
                        {!s.isActive ? <span className="ml-2 text-xs">(inactive)</span> : null}
                      </span>
                      {s.categoryName ? <span className="text-xs">{s.categoryName}</span> : null}
                    </span>
                    <span className="tabular-nums">
                      {formatDuration(s.durationMin)} · {formatPrice(s.price)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <div className="grid gap-6 md:grid-cols-2">
            <Card title="Hours">
              <HoursTable hours={shop.hours} closures={[]} timezone={shop.timezone} />
            </Card>
            <Card title="Staff">
              <ul className="flex flex-col gap-2 text-sm">
                {shop.staff.map((s) => (
                  <li key={s.id} className="flex justify-between gap-2">
                    <span className={cn(!s.isActive && 'text-muted-foreground')}>
                      {s.name}
                      {!s.isActive ? ' (inactive)' : ''}
                    </span>
                    <span className="text-muted-foreground tabular-nums">
                      {s.serviceCount} {s.serviceCount === 1 ? 'service' : 'services'}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>

          <Card title="Photos">
            {shop.photos.length === 0 ? (
              <p className="text-sm text-muted-foreground">No gallery photos.</p>
            ) : (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {shop.photos.map((p, i) => (
                  <li
                    key={p.id}
                    className="relative aspect-[4/3] overflow-hidden rounded-lg bg-muted"
                  >
                    <Image
                      src={cloudinaryImageUrl(p.url, 480)}
                      alt={`${shop.name} gallery photo ${i + 1}`}
                      fill
                      sizes="(min-width: 640px) 240px, 50vw"
                      className={cn('object-cover', p.isHidden && 'opacity-40')}
                    />
                    {p.isHidden ? (
                      <span className="absolute top-2 left-2 rounded-full bg-cancelled px-2 py-0.5 text-xs font-medium text-cancelled-foreground">
                        Hidden
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <aside className="flex flex-col gap-6 lg:sticky lg:top-6">
          <ShopActions shop={shop} />
          <Card title="Owner">
            <div className="flex flex-col gap-2 text-sm">
              <Link
                href={`/admin/users/${shop.owner.id}`}
                className="w-fit cursor-pointer font-medium underline-offset-4 hover:text-brand hover:underline focus-visible:rounded-sm focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                {shop.owner.name}
              </Link>
              <span className="flex items-center gap-2 break-all">
                <Mail aria-hidden="true" className="size-4 shrink-0" />
                {shop.owner.email}
                {shop.owner.emailVerified ? '' : ' (not verified)'}
              </span>
              {shop.owner.phone ? (
                <span className="flex items-center gap-2 tabular-nums">
                  <Phone aria-hidden="true" className="size-4" />
                  {shop.owner.phone}
                </span>
              ) : null}
              <span className="text-muted-foreground">
                Joined {adminDate(shop.owner.createdAt)}
              </span>
              <UserStatusBadge isActive={shop.owner.isActive} />
            </div>
          </Card>
          <Card title="Bookings">
            <dl className="grid grid-cols-3 gap-2 text-center">
              {(
                [
                  ['Upcoming', shop.bookingStats.upcomingActive],
                  ['Completed', shop.bookingStats.completed],
                  ['Cancelled', shop.bookingStats.cancelled],
                ] as const
              ).map(([label, n]) => (
                <div key={label} className="flex flex-col-reverse rounded-lg bg-muted p-2">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="text-xl font-semibold tabular-nums">{n}</dd>
                </div>
              ))}
            </dl>
          </Card>
          <LogHistory entries={shop.history} />
        </aside>
      </div>
    </>
  );
}
