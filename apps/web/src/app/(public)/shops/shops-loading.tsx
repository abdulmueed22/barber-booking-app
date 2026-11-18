import { ShopGridSkeleton } from '@/components/shop/shop-card-skeleton';
import { Skeleton } from '@/components/ui/skeleton';

/** Same layout as the results page, so nothing jumps when results arrive. */
export function ShopsLoading() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-11 w-full" />
      <div className="grid gap-8 lg:grid-cols-[280px_1fr]">
        <div className="hidden flex-col gap-4 lg:flex" aria-hidden="true">
          <Skeleton className="h-6 w-24" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
        <div className="flex flex-col gap-5">
          <Skeleton className="h-9 w-64" />
          <ShopGridSkeleton count={6} label="Loading shops" />
        </div>
      </div>
    </div>
  );
}
