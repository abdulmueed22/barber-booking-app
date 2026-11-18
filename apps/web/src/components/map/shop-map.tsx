'use client';

import dynamic from 'next/dynamic';
import { Skeleton } from '@/components/ui/skeleton';

const ShopMapInner = dynamic(() => import('./shop-map-inner'), {
  ssr: false,
  loading: () => <Skeleton className="h-60 w-full rounded-xl" />,
});

export function ShopMap(props: { lat: number; lng: number; name: string }) {
  return <ShopMapInner {...props} />;
}
