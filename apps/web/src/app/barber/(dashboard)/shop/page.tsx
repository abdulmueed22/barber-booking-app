import type { Metadata } from 'next';
import { ShopProfileView } from '@/components/barber/dashboard-views';

export const metadata: Metadata = { title: 'Shop profile' };

export default function Page() {
  return <ShopProfileView />;
}
