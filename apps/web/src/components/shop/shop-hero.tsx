import type { PublicShop } from '@barber/shared';
import { MapPin, Phone } from 'lucide-react';
import Image from 'next/image';
import type { ReactNode } from 'react';
import { OpenStatus } from '@/components/shop/open-status';
import { RatingStars } from '@/components/shop/rating-stars';
import { cloudinaryImageUrl } from '@/lib/cloudinary';
import { formatPlace } from '@/lib/format';

export function ShopHero({ shop, action }: { shop: PublicShop; action?: ReactNode }) {
  const place = formatPlace(shop.area, shop.city);
  return (
    <header>
      <div className="relative aspect-video w-full bg-primary lg:aspect-[21/9] lg:max-h-[420px]">
        {shop.coverUrl && (
          <Image
            src={cloudinaryImageUrl(shop.coverUrl, 1600)}
            alt={`${shop.name} cover photo`}
            fill
            loading="eager"
            fetchPriority="high"
            sizes="100vw"
            className="object-cover"
          />
        )}
      </div>
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 pt-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-4">
          {shop.logoUrl && (
            <Image
              src={cloudinaryImageUrl(shop.logoUrl, 160)}
              alt=""
              width={64}
              height={64}
              className="-mt-12 size-16 shrink-0 rounded-full border-4 border-background bg-card object-cover shadow-sm"
            />
          )}
          <div className="flex min-w-0 flex-col gap-1.5">
            <h1 className="font-heading text-3xl leading-tight font-bold sm:text-4xl">
              {shop.name}
            </h1>
            {place && (
              <p className="flex items-center gap-1.5 text-muted-foreground">
                <MapPin aria-hidden="true" className="size-4 shrink-0" />
                {place}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <a
                href="#reviews"
                className="inline-flex min-h-11 cursor-pointer items-center rounded-sm hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none"
              >
                <RatingStars avg={shop.avgRating} count={shop.reviewCount} />
              </a>
              <OpenStatus
                hours={shop.hours}
                closures={shop.closures}
                timezone={shop.timezone}
                serverIsOpen={shop.isOpenNow}
              />
              {shop.phone && (
                <a
                  href={`tel:${shop.phone}`}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-sm text-sm font-medium hover:text-brand focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none"
                >
                  <Phone aria-hidden="true" className="size-4" />
                  <span className="tabular-nums">{shop.phone}</span>
                </a>
              )}
            </div>
          </div>
        </div>
        {action}
      </div>
    </header>
  );
}
