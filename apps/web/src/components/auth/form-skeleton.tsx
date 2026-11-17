import { Skeleton } from '@/components/ui/skeleton';

/** Suspense fallback for auth forms (they read the URL with useSearchParams). */
export function FormSkeleton({ fields = 2 }: { fields?: number }) {
  return (
    <div role="status" aria-label="Loading form" className="flex flex-col gap-5">
      {Array.from({ length: fields }, (_, i) => (
        <div key={i} className="flex flex-col gap-3">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-11 w-full rounded-lg" />
        </div>
      ))}
      <Skeleton className="mt-1 h-12 w-full rounded-lg" />
    </div>
  );
}
