import type { Metadata } from 'next';
import { AdminDashboard } from '@/components/admin/dashboard/admin-dashboard';

export const metadata: Metadata = { title: 'Dashboard' };

/** Platform numbers, bookings over time and top shops (task 9.5). */
export default function AdminHomePage() {
  return <AdminDashboard />;
}
