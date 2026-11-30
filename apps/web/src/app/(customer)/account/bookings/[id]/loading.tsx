import { BookingDetailSkeleton } from '@/components/booking/booking-success';

export default function Loading() {
  return (
    <div className="flex flex-1 flex-col">
      <main className="mx-auto flex w-full max-w-3xl flex-col px-4 py-8">
        <BookingDetailSkeleton />
      </main>
    </div>
  );
}
