import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AdminPageHeader } from '@/components/admin/admin-page-header';
import { UserList } from '@/components/admin/users/user-list';
import { Skeleton } from '@/components/ui/skeleton';

export const metadata: Metadata = { title: 'Users' };

/** Search, filter, deactivate and reactivate users (task 9.3). */
export default function AdminUsersPage() {
  return (
    <>
      <AdminPageHeader title="Users" description="Customers, barbers and admins." />
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <UserList />
      </Suspense>
    </>
  );
}
