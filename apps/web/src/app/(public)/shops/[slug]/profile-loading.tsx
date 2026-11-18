import { Skeleton } from '@/components/ui/skeleton';

/** Hero with its aspect ratio reserved, then two section placeholders. */
export function ShopProfileLoading() {
  return (
    <div role="status" aria-label="Loading shop" className="flex flex-col pb-24">
      <Skeleton className="aspect-video w-full rounded-none lg:aspect-[21/9] lg:max-h-[420px]" />
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 pt-5">
        <Skeleton className="h-10 w-2/3 max-w-md" />
        <Skeleton className="h-5 w-48" />
      </div>
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 pt-10 lg:grid-cols-[1fr_340px]">
        <div className="flex flex-col gap-4">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
        <Skeleton className="hidden h-64 w-full lg:block" />
      </div>
    </div>
  );
}
