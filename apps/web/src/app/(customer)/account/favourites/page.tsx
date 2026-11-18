import type { Metadata } from 'next';
import { Suspense } from 'react';
import { FavouritesGrid } from '@/components/account/favourites-grid';
import { SiteHeader } from '@/components/layout/site-header';
import { ShopGridSkeleton } from '@/components/shop/shop-card-skeleton';

export const metadata: Metadata = { title: 'Favourite shops', robots: { index: false } };

/** Customer area (proxy.ts allows customers only). Data loads on the client for this user. */
export default function FavouritesPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
        <h1 className="font-heading text-3xl font-semibold">Favourite shops</h1>
        <Suspense fallback={<ShopGridSkeleton count={6} label="Loading favourites" />}>
          <FavouritesGrid />
        </Suspense>
      </main>
    </div>
  );
}
