import { ShopGridSkeleton } from '@/components/shop/shop-card-skeleton';

export default function Loading() {
  return (
    <div className="flex flex-1 flex-col">
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8">
        <h1 className="font-heading text-3xl font-semibold">Favourite shops</h1>
        <ShopGridSkeleton count={6} label="Loading favourites" />
      </main>
    </div>
  );
}
