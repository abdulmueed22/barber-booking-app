'use client';

import type { ShopCard } from '@barber/shared';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Skeleton } from '@/components/ui/skeleton';
import type { MapPoint } from './results-map-inner';

const ResultsMapInner = dynamic(() => import('./results-map-inner'), {
  ssr: false,
  loading: () => <Skeleton className="h-[min(70dvh,640px)] w-full rounded-xl" />,
});

type Located = ShopCard & { lat: number; lng: number };

const hasPoint = (s: ShopCard): s is Located => s.lat !== null && s.lng !== null;

/**
 * The results on a map. A visually hidden list of the same shops follows it, so keyboard and
 * screen-reader users get every result without the map.
 */
export function ResultsMap({ shops, center }: { shops: ShopCard[]; center: MapPoint | null }) {
  const located = shops.filter(hasPoint);
  const missing = shops.length - located.length;
  return (
    <div className="flex flex-col gap-2">
      <ResultsMapInner shops={located} center={center} />
      {missing > 0 && (
        <p className="text-sm text-muted-foreground">
          {missing === 1 ? '1 shop is' : `${missing} shops are`} not on the map (no location yet).
        </p>
      )}
      <ul className="sr-only" aria-label="Shops on the map">
        {shops.map((s) => (
          <li key={s.id}>
            <Link href={`/shops/${s.slug}`}>{s.name}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
