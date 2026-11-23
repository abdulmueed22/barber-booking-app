import { Skeleton } from '@/components/ui/skeleton';

export default function CalendarLoading() {
  return (
    <div role="status" aria-label="Loading calendar" className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <Skeleton className="size-11" />
        <Skeleton className="size-11" />
        <Skeleton className="h-11 w-20" />
        <Skeleton className="h-11 w-48" />
      </div>
      <Skeleton className="h-[60dvh] w-full rounded-xl" />
    </div>
  );
}
