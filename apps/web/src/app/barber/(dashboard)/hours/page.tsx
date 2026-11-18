import type { Metadata } from 'next';
import { HoursView } from '@/components/barber/dashboard-views';

export const metadata: Metadata = { title: 'Hours & time off' };

export default function Page() {
  return <HoursView />;
}
