import { Skeleton } from '@/components/ui/skeleton';

export default function BookingsLoading() {
  return (
    <div role="status" aria-label="Loading bookings" className="flex flex-col gap-3">
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-11 w-2/3" />
      {Array.from({ length: 8 }, (_, i) => (
        <Skeleton key={i} className="h-14 w-full rounded-lg" />
      ))}
    </div>
  );
}
