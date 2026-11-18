import type { PublicService } from '@barber/shared';
import { CalendarClock, Scissors, UserRound } from 'lucide-react';
import { formatDateTime } from '@/lib/booking-format';
import { formatDuration, formatPrice } from '@/lib/format';

type Props = {
  services: PublicService[];
  /** "Any available barber" when no staff was chosen. */
  staffLabel: string | null;
  start: string | null;
  timezone: string;
  totalPrice: number;
  durationMin: number;
};

/** Running summary: sticky card on desktop, bottom sheet on phones (spec 5.4). */
export function BookingSummary({
  services,
  staffLabel,
  start,
  timezone,
  totalPrice,
  durationMin,
}: Props) {
  return (
    <div className="flex flex-col gap-4">
      {services.length === 0 ? (
        <p className="text-sm text-muted-foreground">No services picked yet.</p>
      ) : (
        <ul className="flex flex-col gap-2" aria-label="Chosen services">
          {services.map((s) => (
            <li key={s.id} className="flex items-start justify-between gap-3 text-sm">
              <span className="flex items-start gap-2">
                <Scissors
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                />
                {s.name}
              </span>
              <span className="tabular-nums">{formatPrice(s.price)}</span>
            </li>
          ))}
        </ul>
      )}
      {staffLabel && (
        <p className="flex items-center gap-2 text-sm">
          <UserRound aria-hidden="true" className="size-4 text-muted-foreground" />
          {staffLabel}
        </p>
      )}
      {start && (
        <p className="flex items-center gap-2 text-sm tabular-nums">
          <CalendarClock aria-hidden="true" className="size-4 text-muted-foreground" />
          {formatDateTime(start, timezone)}
        </p>
      )}
      <div className="flex items-end justify-between border-t border-border pt-3">
        <span className="text-sm text-muted-foreground tabular-nums">
          {durationMin > 0 ? formatDuration(durationMin) : ''}
        </span>
        <span className="text-right">
          <span className="block text-xs text-muted-foreground">Total</span>
          <span className="text-lg font-semibold tabular-nums">{formatPrice(totalPrice)}</span>
        </span>
      </div>
    </div>
  );
}
