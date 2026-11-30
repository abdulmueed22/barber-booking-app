import { BookingFlowSkeleton } from '@/components/booking/booking-flow';

export default function Loading() {
  return (
    <div className="flex flex-1 flex-col">
      <main className="mx-auto flex w-full max-w-6xl flex-col px-4 py-6">
        <BookingFlowSkeleton />
      </main>
    </div>
  );
}
