import { Skeleton } from '@/components/ui/skeleton';

/** Same box as `ShopCard`, so nothing moves when the real card arrives. */
export function ShopCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm"
    >
      <Skeleton className="aspect-video rounded-none" />
      <div className="flex flex-col gap-3 p-4">
        <Skeleton className="h-6 w-3/4" />
        <Skeleton className="h-4 w-1/2" />
        <div className="flex justify-between">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-24" />
        </div>
      </div>
    </div>
  );
}

/** A labelled grid of skeleton cards for loading states. */
export function ShopGridSkeleton({
  count = 6,
  label = 'Loading shops',
}: {
  count?: number;
  label?: string;
}) {
  return (
    <div role="status" aria-label={label} className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }, (_, i) => (
        <ShopCardSkeleton key={i} />
      ))}
    </div>
  );
}
