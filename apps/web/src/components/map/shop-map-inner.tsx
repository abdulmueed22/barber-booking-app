'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { MapPin } from 'lucide-react';
import { useMemo } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MapContainer, Marker, TileLayer } from 'react-leaflet';

export const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
export const OSM_TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

/** Brass pin as a div icon (Leaflet's default icon paths break under bundlers). */
export function usePinIcon(size = 36) {
  return useMemo(
    () =>
      L.divIcon({
        className: 'text-brand drop-shadow',
        html: renderToStaticMarkup(
          <MapPin
            width={size}
            height={size}
            strokeWidth={2.25}
            fill="currentColor"
            stroke="white"
          />,
        ),
        iconSize: [size, size],
        iconAnchor: [size / 2, size - 2],
        popupAnchor: [0, -size + 4],
      }),
    [size],
  );
}

/** Read-only map with one pin. Loaded with next/dynamic (ssr: false): Leaflet needs `window`. */
export default function ShopMapInner({
  lat,
  lng,
  name,
}: {
  lat: number;
  lng: number;
  name: string;
}) {
  const icon = usePinIcon();
  return (
    <MapContainer
      center={[lat, lng]}
      zoom={15}
      scrollWheelZoom={false}
      className="h-60 w-full rounded-xl border border-border"
      aria-label={`Map showing ${name}`}
    >
      <TileLayer attribution={OSM_ATTRIBUTION} url={OSM_TILES} />
      <Marker position={[lat, lng]} icon={icon} title={name} alt={name} />
    </MapContainer>
  );
}
