import type { Metadata } from 'next';
import { AdminPageHeader } from '@/components/admin/admin-page-header';

export const metadata: Metadata = { title: 'Dashboard' };

/** The admin home. Stats and charts arrive with task 9.5. */
export default function AdminHomePage() {
  return <AdminPageHeader title="Dashboard" description="Platform overview." />;
}
