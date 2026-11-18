'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { MapPin } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';

export type LatLng = { lat: number; lng: number };

/** Lahore, the default centre when the shop has no pin yet. */
export const DEFAULT_CENTER: LatLng = { lat: 31.5204, lng: 74.3587 };

const round6 = (value: number) => Math.round(value * 1e6) / 1e6;

function ClickToMove({ onChange }: { onChange: (value: LatLng) => void }) {
  useMapEvents({
    click(event) {
      onChange({ lat: round6(event.latlng.lat), lng: round6(event.latlng.lng) });
    },
  });
  return null;
}

/** Pans to the pin when it moves from outside the map (search result, typed coordinates). */
function FollowPin({ value }: { value: LatLng | null }) {
  const map = useMap();
  useEffect(() => {
    if (value) map.setView([value.lat, value.lng], Math.max(map.getZoom(), 15));
  }, [map, value]);
  return null;
}

/**
 * The Leaflet part of `<LocationPicker>`. Loaded with next/dynamic (ssr: false), because Leaflet needs `window`.
 * The marker is a div icon with a lucide pin, which avoids Leaflet's broken default icon paths in bundlers.
 */
export default function LocationPickerMap({
  value,
  onChange,
}: {
  value: LatLng | null;
  onChange: (value: LatLng) => void;
}) {
  const icon = useMemo(
    () =>
      L.divIcon({
        className: 'text-brand drop-shadow',
        html: renderToStaticMarkup(
          <MapPin width={36} height={36} strokeWidth={2.25} fill="currentColor" stroke="white" />,
        ),
        iconSize: [36, 36],
        iconAnchor: [18, 34],
      }),
    [],
  );
  const center = value ?? DEFAULT_CENTER;

  return (
    <MapContainer
      center={[center.lat, center.lng]}
      zoom={value ? 15 : 12}
      scrollWheelZoom={false}
      className="h-60 w-full rounded-xl border border-border sm:h-72"
      aria-label="Shop location map"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <ClickToMove onChange={onChange} />
      <FollowPin value={value} />
      {value ? (
        <Marker
          position={[value.lat, value.lng]}
          icon={icon}
          draggable
          keyboard={false}
          title="Shop location. Drag to adjust."
          eventHandlers={{
            dragend(event) {
              const point = (event.target as L.Marker).getLatLng();
              onChange({ lat: round6(point.lat), lng: round6(point.lng) });
            },
          }}
        />
      ) : null}
    </MapContainer>
  );
}
