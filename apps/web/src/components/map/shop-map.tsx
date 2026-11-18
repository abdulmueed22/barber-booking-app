'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';

const ShopMapInner = dynamic(() => import('./shop-map-inner'), {
  ssr: false,
  loading: () => <Skeleton className="h-60 w-full rounded-xl" />,
});

/**
 * Read-only shop map. Leaflet only loads when the map scrolls near the viewport (it sits below the
 * fold on phones), which keeps it off the critical path of the shop page.
 */
export function ShopMap(props: { lat: number; lng: number; name: string }) {
  const holder = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = holder.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={holder} className="min-h-60">
      {visible ? <ShopMapInner {...props} /> : <Skeleton className="h-60 w-full rounded-xl" />}
    </div>
  );
}
