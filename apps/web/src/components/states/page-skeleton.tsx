import { Skeleton } from '@/components/ui/skeleton';

export type PageSkeletonVariant = 'list' | 'detail' | 'form' | 'dashboard';

/** Route-level loading placeholder (task 11.1). Blocks mirror the final layout to keep layout shift low. */
export function PageSkeleton({
  variant,
  className = '',
}: {
  variant: PageSkeletonVariant;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-label="Loading"
      data-variant={variant}
      className={`mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 ${className}`}
    >
      <span className="sr-only">Loading…</span>
      <Skeleton className="h-9 w-56" />
      {variant === 'dashboard' ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-28 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-64 rounded-xl" />
        </>
      ) : null}
      {variant === 'list' ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-20 rounded-xl" />
          ))}
        </div>
      ) : null}
      {variant === 'detail' ? (
        <>
          <Skeleton className="h-48 rounded-xl" />
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-32 rounded-xl" />
            <Skeleton className="h-32 rounded-xl" />
          </div>
        </>
      ) : null}
      {variant === 'form' ? (
        <div className="flex max-w-xl flex-col gap-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-11 rounded-lg" />
            </div>
          ))}
          <Skeleton className="h-11 w-32 rounded-lg" />
        </div>
      ) : null}
    </div>
  );
}
