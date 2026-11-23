import type { BookingStatus } from '@barber/shared';
import { CheckCheck, CircleCheck, CircleX, Clock, UserX, type LucideIcon } from 'lucide-react';
import { bookingStatusLabel, bookingStatusTone } from '@/lib/booking-status';
import { cn } from '@/lib/utils';

/** Status icons, so status never relies on colour alone. */
export const BOOKING_STATUS_ICONS: Record<BookingStatus, LucideIcon> = {
  pending: Clock,
  confirmed: CircleCheck,
  completed: CheckCheck,
  cancelled: CircleX,
  no_show: UserX,
};

/** Status badge: colour + icon + label, never colour alone (CLAUDE.md §5). */
export function BookingStatusBadge({
  status,
  className,
}: {
  status: BookingStatus;
  className?: string;
}) {
  const Icon = BOOKING_STATUS_ICONS[status];
  return (
    <span
      className={cn(
        'inline-flex w-fit items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium',
        bookingStatusTone(status),
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {bookingStatusLabel(status)}
    </span>
  );
}
