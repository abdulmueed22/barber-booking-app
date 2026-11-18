import type { ShopCard as ShopCardData } from '@barber/shared';
import { MapPin, Navigation, Scissors } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { OpenBadge } from '@/components/shop/open-badge';
import { RatingStars } from '@/components/shop/rating-stars';
import { cloudinaryImageUrl } from '@/lib/cloudinary';
import { formatDistance, formatPlace, formatPrice } from '@/lib/format';

/**
 * A shop in a results grid. The name link stretches over the whole card; `action` (the heart)
 * sits above it. No server-only imports: the favourites page renders it on the client.
 */
export function ShopCard({
  shop,
  action,
  headingLevel = 'h3',
  eager = false,
}: {
  shop: ShopCardData;
  action?: ReactNode;
  headingLevel?: 'h2' | 'h3';
  /** Above the fold (first results): load the cover at once, at high priority (LCP). */
  eager?: boolean;
}) {
  const Heading = headingLevel;
  const place = formatPlace(shop.area, shop.city);
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-sm transition-shadow duration-200 focus-within:ring-[3px] focus-within:ring-ring/60 hover:shadow-md motion-reduce:transition-none">
      <div className="relative aspect-video bg-muted">
        {shop.coverUrl ? (
          <Image
            src={cloudinaryImageUrl(shop.coverUrl, 640)}
            alt={`${shop.name} cover photo`}
            fill
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            {...(eager ? { loading: 'eager' as const, fetchPriority: 'high' as const } : {})}
            className="object-cover"
          />
        ) : (
          <div className="flex size-full items-center justify-center">
            <Scissors aria-hidden="true" className="size-10 text-muted-foreground" />
          </div>
        )}
        {shop.logoUrl && (
          <Image
            src={cloudinaryImageUrl(shop.logoUrl, 96)}
            alt=""
            width={40}
            height={40}
            className="absolute bottom-2 left-3 size-10 rounded-full border-2 border-card bg-card object-cover"
          />
        )}
        {action && <div className="absolute top-2 right-2 z-10">{action}</div>}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <Heading className="font-heading text-lg leading-snug font-semibold">
            <Link
              href={`/shops/${shop.slug}`}
              className="cursor-pointer rounded-sm outline-none after:absolute after:inset-0 hover:text-brand focus-visible:outline-none"
            >
              {shop.name}
            </Link>
          </Heading>
          <OpenBadge isOpen={shop.isOpenNow} className="mt-1 shrink-0" />
        </div>
        {place && (
          <p className="flex items-center gap-1 text-sm text-muted-foreground">
            <MapPin aria-hidden="true" className="size-4 shrink-0" />
            {place}
          </p>
        )}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-1">
          <RatingStars avg={shop.avgRating} count={shop.reviewCount} />
          {shop.minPrice !== null && (
            <span className="text-sm tabular-nums">
              From <span className="font-semibold">{formatPrice(shop.minPrice)}</span>
            </span>
          )}
        </div>
        {shop.distanceKm !== null && (
          <p className="flex items-center gap-1 text-sm text-muted-foreground tabular-nums">
            <Navigation aria-hidden="true" className="size-3.5" />
            {formatDistance(shop.distanceKm)} away
          </p>
        )}
      </div>
    </article>
  );
}
