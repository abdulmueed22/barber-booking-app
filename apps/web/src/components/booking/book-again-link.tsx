import type { BookingSummary } from '@barber/shared';
import { RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { bookAgainHref } from '@/lib/booking-flow';

/**
 * "Book again" (5.7, FR-BOOK-09): opens the booking flow with the same services and barber, on the date
 * step. The flow drops anything no longer offered and says so.
 */
export function BookAgainLink({
  booking,
}: {
  booking: Pick<BookingSummary, 'shop' | 'services' | 'staff'>;
}) {
  return (
    <Button asChild variant="outline" className="h-11 cursor-pointer">
      <Link href={bookAgainHref(booking)} aria-label={`Book again at ${booking.shop.name}`}>
        <RotateCcw aria-hidden="true" />
        Book again
      </Link>
    </Button>
  );
}
