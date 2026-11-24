import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AdminPageHeader } from '@/components/admin/admin-page-header';
import { ShopList } from '@/components/admin/shops/shop-list';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = { title: 'Shops' };

/** Shop approval queue and lists by status (task 9.2). */
export default function AdminShopsPage() {
  return (
    <>
      <AdminPageHeader
        title="Shops"
        description="Approve new shops, and suspend or reactivate live ones."
      />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <ShopList />
      </Suspense>
    </>
  );
}
