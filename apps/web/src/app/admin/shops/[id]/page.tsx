import type { Metadata } from 'next';
import { ShopReview } from '@/components/admin/shops/shop-review';

export const metadata: Metadata = { title: 'Shop review' };

/** Full shop details with approve, reject, suspend and reactivate (task 9.2). */
export default async function AdminShopPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ShopReview id={id} />;
}
