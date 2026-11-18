'use client';

import type { BookingDetail } from '@barber/shared';
import { CalendarPlus, Navigation } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { buildIcs, directionsUrl, icsFileName } from '@/lib/ics';

/** Downloads the booking as an `.ics` file (spec 5.5). */
export function AddToCalendarButton({ booking }: { booking: BookingDetail }) {
  const download = () => {
    const blob = new Blob([buildIcs(booking, window.location.origin)], {
      type: 'text/calendar;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = icsFileName(booking);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };
  return (
    <Button type="button" variant="outline" className="h-11 cursor-pointer" onClick={download}>
      <CalendarPlus aria-hidden="true" />
      Add to calendar
    </Button>
  );
}

/** External directions link; renders nothing without a pin or an address. */
export function DirectionsLink({ shop }: { shop: BookingDetail['shop'] }) {
  const href = directionsUrl(shop);
  if (!href) return null;
  return (
    <Button asChild variant="outline" className="h-11 cursor-pointer">
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Directions to ${shop.name} (opens in a new tab)`}
      >
        <Navigation aria-hidden="true" />
        Directions
      </a>
    </Button>
  );
}
