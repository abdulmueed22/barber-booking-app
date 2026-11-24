import { PLATFORM_TIMEZONE, type AdminBookingItem } from '@barber/shared';
import { formatInTimeZone } from 'date-fns-tz';

/** "Nadia Khan", "Walk-in · Tariq" or "Walk-in". */
export function bookingCustomer(b: Pick<AdminBookingItem, 'customer' | 'walkInName'>): string {
  if (b.customer) return b.customer.name;
  return b.walkInName ? `Walk-in · ${b.walkInName}` : 'Walk-in';
}

/** Shop-local "02 Jun 2032, 11:50 PM". */
export function bookingWhen(b: Pick<AdminBookingItem, 'startsAt' | 'shop'>): string {
  return formatInTimeZone(b.startsAt, b.shop.timezone, 'dd MMM yyyy, h:mm a');
}

/** Shops outside the platform zone get a time zone hint next to the time. */
export function zoneHint(b: Pick<AdminBookingItem, 'shop'>): string | null {
  return b.shop.timezone === PLATFORM_TIMEZONE ? null : b.shop.timezone;
}

export const serviceList = (b: Pick<AdminBookingItem, 'services'>) =>
  b.services.map((s) => s.name).join(', ');
