'use client';

import type { StatsRange } from '@barber/shared';
import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { adminDateTime } from '@/lib/admin-format';
import { useAdminStats } from '@/lib/queries/admin';
import { cn } from '@/lib/utils';
import { AdminPageHeader } from '../admin-page-header';
import { BookingsChart } from './bookings-chart';
import { StatCards } from './stat-cards';
import { TopShops } from './top-shops';

/** `/admin` (task 9.5): stat cards, bookings over time and top shops. */
export function AdminDashboard() {
  const [range, setRange] = useState<StatsRange>('30d');
  const query = useAdminStats(range);

  return (
    <>
      <AdminPageHeader
        title="Dashboard"
        description={
          query.data ? `Updated ${adminDateTime(query.data.generatedAt)}` : 'Platform overview'
        }
        actions={
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Refresh numbers"
            className="size-11 cursor-pointer"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            <RefreshCw
              aria-hidden="true"
              className={cn(query.isFetching && 'animate-spin motion-reduce:animate-none')}
            />
          </Button>
        }
      />
      {query.isError ? (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center gap-3">
            The dashboard could not be loaded.
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="cursor-pointer"
              onClick={() => void query.refetch()}
            >
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : query.isPending ? (
        <div role="status" aria-label="Loading dashboard" className="flex flex-col gap-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-32 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-80 rounded-xl" />
        </div>
      ) : (
        <>
          <StatCards stats={query.data} />
          <div className="grid gap-6 xl:grid-cols-[2fr_1fr]">
            <BookingsChart
              stats={query.data}
              range={range}
              onRangeChange={setRange}
              isFetching={query.isFetching}
            />
            <TopShops shops={query.data.topShops} />
          </div>
        </>
      )}
    </>
  );
}
