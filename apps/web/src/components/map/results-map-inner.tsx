'use client';

import 'leaflet/dist/leaflet.css';
import type { ShopCard } from '@barber/shared';
import L from 'leaflet';
import { useEffect } from 'react';
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet';
import { DEFAULT_CENTER } from '@/components/map/location-picker-map';
import { OSM_ATTRIBUTION, OSM_TILES, usePinIcon } from '@/components/map/shop-map-inner';
import { formatDistance, formatPrice, formatRating } from '@/lib/format';

export type MapPoint = { lat: number; lng: number; radiusKm?: number };

type Located = ShopCard & { lat: number; lng: number };

function FitBounds({ shops, center }: { shops: Located[]; center: MapPoint | null }) {
  const map = useMap();
  useEffect(() => {
    if (center?.radiusKm) {
      map.fitBounds(L.latLng(center.lat, center.lng).toBounds(center.radiusKm * 2000), {
        padding: [40, 40],
      });
    } else if (shops.length > 0) {
      map.fitBounds(L.latLngBounds(shops.map((s) => [s.lat, s.lng])), {
        padding: [40, 40],
        maxZoom: 15,
      });
    }
  }, [map, shops, center]);
  return null;
}

/** Leaflet part of the results map. Loaded with next/dynamic (ssr: false). */
export default function ResultsMapInner({
  shops,
  center,
}: {
  shops: Located[];
  center: MapPoint | null;
}) {
  const icon = usePinIcon(32);
  const start = center ?? shops[0] ?? DEFAULT_CENTER;
  return (
    <MapContainer
      center={[start.lat, start.lng]}
      zoom={12}
      scrollWheelZoom={false}
      className="h-[min(70dvh,640px)] w-full rounded-xl border border-border"
      aria-label="Map of the shops in these results"
    >
      <TileLayer attribution={OSM_ATTRIBUTION} url={OSM_TILES} />
      <FitBounds shops={shops} center={center} />
      {center?.radiusKm && (
        <Circle
          center={[center.lat, center.lng]}
          radius={center.radiusKm * 1000}
          pathOptions={{ className: 'stroke-brand fill-brand', weight: 2, fillOpacity: 0.08 }}
        />
      )}
      {shops.map((shop) => (
        <Marker
          key={shop.id}
          position={[shop.lat, shop.lng]}
          icon={icon}
          title={shop.name}
          alt={shop.name}
        >
          <Popup>
            <div className="flex min-w-48 flex-col gap-1 font-sans text-sm">
              <a
                href={`/shops/${shop.slug}`}
                className="font-heading text-base font-semibold text-foreground underline-offset-2 hover:underline"
              >
                {shop.name}
              </a>
              <span>
                Rating {formatRating(shop.avgRating, shop.reviewCount)}
                {shop.reviewCount > 0 && ` (${shop.reviewCount})`}
                {' · '}
                {shop.isOpenNow ? 'Open now' : 'Closed'}
              </span>
              {shop.minPrice !== null && <span>From {formatPrice(shop.minPrice)}</span>}
              {shop.distanceKm !== null && <span>{formatDistance(shop.distanceKm)} away</span>}
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}
