import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { CategoryLinks } from '@/components/home/category-links';
import { HeroSearch, HeroSearchForm } from '@/components/home/hero-search';
import { HaircutOffer } from '@/components/home/haircut-offer';
import { HowItWorks } from '@/components/home/how-it-works';
import { LogoMark } from '@/components/layout/logo-mark';
import { PartnerCta } from '@/components/home/partner-cta';
import { TopRatedShops } from '@/components/home/top-rated-shops';
import { ShopGridSkeleton } from '@/components/shop/shop-card-skeleton';
import { pageOpenGraph } from '@/lib/seo';

const description =
  'Find top-rated barbershops in your city, see prices and open hours, and book a time slot online.';

export const metadata: Metadata = {
  title: 'Book a barber near you',
  description,
  alternates: { canonical: '/' },
  openGraph: pageOpenGraph('Book a barber near you', description, '/'),
};

/**
 * Home (task 4.3). The hero, headings and static sections are prerendered; every API-backed part
 * streams in at request time inside <Suspense>, so `next build` never needs the API.
 */
export default function HomePage() {
  return (
    <main className="flex flex-col">
      <section className="bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-6xl items-center gap-12 px-4 py-16 sm:py-24">
          <div className="flex min-w-0 flex-1 flex-col items-start gap-6">
            <h1 className="max-w-2xl font-heading text-4xl leading-tight font-bold text-balance sm:text-5xl">
              Your next great haircut, booked in a minute
            </h1>
            <p className="max-w-xl text-lg text-primary-foreground/80">
              Compare barbershops near you, see real prices and open hours, and pick a time that
              suits you.
            </p>
            <Suspense fallback={<HeroSearchForm cities={[]} categories={[]} />}>
              <HeroSearch />
            </Suspense>
          </div>
          {/* Desktop only: below lg the search form needs the full width. */}
          <LogoMark
            size={288}
            priority
            className="hidden shadow-md ring-8 ring-brand/30 lg:block"
          />
        </div>
      </section>

      <section aria-labelledby="services-heading" className="mx-auto w-full max-w-6xl px-4 pt-12">
        <h2 id="services-heading" className="font-heading text-2xl font-semibold sm:text-3xl">
          Browse by service
        </h2>
        <div className="mt-5 min-h-11">
          <Suspense fallback={null}>
            <CategoryLinks />
          </Suspense>
        </div>
      </section>

      <HaircutOffer />

      <section aria-labelledby="top-heading" className="mx-auto w-full max-w-6xl px-4 pt-12">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="top-heading" className="font-heading text-2xl font-semibold sm:text-3xl">
            Top-rated barbershops
          </h2>
          <Link
            href="/shops?sort=rating"
            className="inline-flex min-h-11 cursor-pointer items-center rounded-sm font-medium text-brand underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none"
          >
            See all shops
          </Link>
        </div>
        <div className="mt-6">
          <Suspense fallback={<ShopGridSkeleton count={3} label="Loading top-rated shops" />}>
            <TopRatedShops />
          </Suspense>
        </div>
      </section>

      <HowItWorks />
      <PartnerCta />
    </main>
  );
}
