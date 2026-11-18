import { ExternalLink, MapPin } from 'lucide-react';
import { ShopMap } from '@/components/map/shop-map';

export function ShopLocation({
  name,
  address,
  area,
  city,
  lat,
  lng,
}: {
  name: string;
  address: string | null;
  area: string | null;
  city: string | null;
  lat: number | null;
  lng: number | null;
}) {
  const full = [address, area, city].filter(Boolean).join(', ');
  return (
    <div className="flex flex-col gap-3">
      {full && (
        <p className="flex items-start gap-2">
          <MapPin aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          {full}
        </p>
      )}
      {lat !== null && lng !== null && (
        <>
          <ShopMap lat={lat} lng={lng} name={name} />
          <a
            href={`https://www.openstreetmap.org/directions?to=${lat}%2C${lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none"
          >
            Get directions
            <ExternalLink aria-hidden="true" className="size-4" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </>
      )}
    </div>
  );
}
