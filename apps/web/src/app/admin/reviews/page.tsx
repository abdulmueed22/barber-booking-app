import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AdminPageHeader } from '@/components/admin/admin-page-header';
import { ModerationView } from '@/components/admin/moderation/moderation-view';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = { title: 'Moderation' };

/** Reported reviews and gallery photos (task 9.4). */
export default function AdminModerationPage() {
  return (
    <>
      <AdminPageHeader
        title="Moderation"
        description="Hide abusive reviews and photos, or keep what is fine."
      />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <ModerationView />
      </Suspense>
    </>
  );
}
