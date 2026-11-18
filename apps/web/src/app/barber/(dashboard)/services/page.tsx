import type { Metadata } from 'next';
import { ServicesView } from '@/components/barber/dashboard-views';

export const metadata: Metadata = { title: 'Services' };

export default function Page() {
  return <ServicesView />;
}
