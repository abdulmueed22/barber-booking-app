import type { Metadata } from 'next';
import { DashboardHomeView } from '@/components/barber/dashboard-views';

export const metadata: Metadata = { title: 'Dashboard' };

export default function Page() {
  return <DashboardHomeView />;
}
