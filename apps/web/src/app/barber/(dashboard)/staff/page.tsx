import type { Metadata } from 'next';
import { StaffView } from '@/components/barber/dashboard-views';

export const metadata: Metadata = { title: 'Staff' };

export default function Page() {
  return <StaffView />;
}
