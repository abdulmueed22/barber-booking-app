import type { PublicShop } from '@barber/shared';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { BookNowBar, BookNowCard } from '@/components/shop/book-now';
import { FavouriteButton } from '@/components/shop/favourite-button';
import { HoursTable } from '@/components/shop/hours-table';
import { PhotoGallery } from '@/components/shop/photo-gallery';
import { ReviewsSection } from '@/components/shop/reviews-section';
import { ServicesList } from '@/components/shop/services-list';
import { ShopHero } from '@/components/shop/shop-hero';
import { ShopLocation } from '@/components/shop/shop-location';
import { StaffList } from '@/components/shop/staff-list';
import { Skeleton } from '@/components/ui/skeleton';
import { getShop } from '@/lib/public-api';
import { shopJsonLd } from '@/lib/shop-jsonld';
import { shopMetadata } from '@/lib/shop-metadata';
import { siteUrl } from '@/lib/site-url';
import { ShopProfileLoading } from './profile-loading';

type Params = { params: Promise<{ slug: string }> };
type PageProps = Params & {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const shop = await getShop(slug);
  if (!shop) notFound();
  return shopMetadata(shop);
}

export default function ShopPage({ params, searchParams }: PageProps) {
  return (
    <Suspense fallback={<ShopProfileLoading />}>
      <ShopProfile params={params} searchParams={searchParams} />
    </Suspense>
  );
}

function reviewsPageFrom(value: string | string[] | undefined): number {
  const n = Number(Array.isArray(value) ? value[0] : value);
  return Number.isInteger(n) && n >= 1 && n <= 500 ? n : 1;
}

const SECTIONS = [
  { id: 'services', label: 'Services' },
  { id: 'staff', label: 'Staff' },
  { id: 'hours', label: 'Hours' },
  { id: 'location', label: 'Location' },
  { id: 'reviews', label: 'Reviews' },
] as const;

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-20">
      <h2 id={`${id}-heading`} className="mb-4 font-heading text-2xl font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function minPriceOf(shop: PublicShop): number | null {
  return shop.services.length === 0 ? null : Math.min(...shop.services.map((s) => s.price));
}

async function ShopProfile({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const shop = await getShop(slug);
  if (!shop) notFound();
  const reviewsPage = reviewsPageFrom((await searchParams).reviewsPage);
  const minPrice = minPriceOf(shop);
  const showStaff = shop.staff.length > 1;
  const sections = SECTIONS.filter((s) => s.id !== 'staff' || showStaff);

  return (
    <main className="flex flex-col pb-24 lg:pb-12">
      <script
        type="application/ld+json"
        // Escaped by shopJsonLd: `<` cannot close the tag (task 11.2).
        dangerouslySetInnerHTML={{ __html: shopJsonLd(shop, siteUrl()) }}
      />
      <ShopHero
        shop={shop}
        action={<FavouriteButton shopId={shop.id} shopName={shop.name} variant="inline" />}
      />

      <nav
        aria-label="Shop sections"
        className="sticky top-0 z-20 mt-4 hidden border-y border-border bg-background/95 backdrop-blur md:block"
      >
        <ul className="mx-auto flex max-w-6xl gap-1 px-4">
          {sections.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                className="inline-flex min-h-11 cursor-pointer items-center rounded-sm px-3 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none"
              >
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {/* One copy of each section. Below 1024 px: details, hours and location, then reviews.
          From 1024 px: details and reviews on the left, a sticky-free aside on the right. */}
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 pt-8 lg:grid-cols-[1fr_340px] lg:grid-rows-[auto_1fr]">
        <div className="flex min-w-0 flex-col gap-10 lg:col-start-1 lg:row-start-1">
          {shop.description && (
            <section aria-labelledby="about-heading">
              <h2 id="about-heading" className="mb-3 font-heading text-2xl font-semibold">
                About
              </h2>
              <p className="whitespace-pre-line">{shop.description}</p>
            </section>
          )}
          {shop.photos.length > 0 && (
            <section aria-labelledby="photos-heading">
              <h2 id="photos-heading" className="mb-4 font-heading text-2xl font-semibold">
                Photos
              </h2>
              <PhotoGallery photos={shop.photos} shopName={shop.name} />
            </section>
          )}
          <Section id="services" title="Services and prices">
            <ServicesList services={shop.services} slug={shop.slug} />
          </Section>
          {showStaff && (
            <Section id="staff" title="Staff">
              <StaffList staff={shop.staff} services={shop.services} />
            </Section>
          )}
        </div>

        <aside
          aria-label="Booking, hours and location"
          className="flex flex-col gap-10 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:gap-8"
        >
          <div className="hidden lg:block">
            <BookNowCard slug={shop.slug} minPrice={minPrice} />
          </div>
          <Section id="hours" title="Opening hours">
            <HoursTable hours={shop.hours} closures={shop.closures} timezone={shop.timezone} />
          </Section>
          <Section id="location" title="Location">
            <ShopLocation {...shop} />
          </Section>
        </aside>

        <div className="min-w-0 lg:col-start-1 lg:row-start-2">
          <Section
            id="reviews"
            title={
              shop.reviewCount > 0
                ? `Reviews · ${shop.avgRating.toFixed(1)} out of 5 (${shop.reviewCount})`
                : 'Reviews'
            }
          >
            <Suspense
              fallback={
                <div role="status" aria-label="Loading reviews" className="flex flex-col gap-3">
                  <Skeleton className="h-24 w-full" />
                  <Skeleton className="h-24 w-full" />
                </div>
              }
            >
              <ReviewsSection
                shopId={shop.id}
                slug={shop.slug}
                timezone={shop.timezone}
                page={reviewsPage}
              />
            </Suspense>
          </Section>
        </div>
      </div>

      <BookNowBar slug={shop.slug} minPrice={minPrice} />
    </main>
  );
}
