import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AdminPageHeader } from '@/components/admin/admin-page-header';
import { LogList } from '@/components/admin/logs/log-list';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = { title: 'Activity log' };

/** Every admin action with time, admin and target (task 9.8). */
export default function AdminLogsPage() {
  return (
    <>
      <AdminPageHeader
        title="Activity log"
        description="Every change made from the admin panel. Times are Pakistan time."
      />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <LogList />
      </Suspense>
    </>
  );
}
