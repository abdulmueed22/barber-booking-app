import type { Metadata } from 'next';
import { UserDetail } from '@/components/admin/users/user-detail';

export const metadata: Metadata = { title: 'User' };

/** One user's profile, activity and account status (task 9.3). */
export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <UserDetail id={id} />;
}
