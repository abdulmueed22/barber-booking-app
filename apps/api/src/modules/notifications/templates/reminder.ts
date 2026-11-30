import { formatPrice } from '@barber/shared';
import { formatInTimeZone } from 'date-fns-tz';
import type { RenderedEmail } from '../../../lib/email';
import { appLink, formatEmailTime, renderEmail, type EmailDetail } from './layout';

/** Reminder emails (task 8.4): 24 hours and 1 hour before a confirmed booking. */
export type ReminderInput = {
  window: '24h' | '1h';
  name: string;
  startsAt: string;
  shop: {
    name: string;
    address: string | null;
    timezone: string;
    lat: number | null;
    lng: number | null;
  };
  staffName: string;
  services: string[];
  totalPrice: number;
  appUrl: string;
  /** When the email is sent. Decides "today" vs "tomorrow" by the shop-local date (Phase 8 review). */
  sentAt?: string;
};

const DAY_MS = 24 * 60 * 60_000;

/** "today", "tomorrow" or "on 03 Dec", by the shop-local calendar date of `startsAt` against `sentAt`. */
export function reminderDay(startsAt: string, sentAt: string, timezone: string): string {
  const day = (iso: string) => formatInTimeZone(iso, timezone, 'yyyy-MM-dd');
  const start = day(startsAt);
  if (start === day(sentAt)) return 'today';
  if (start === day(new Date(Date.parse(sentAt) + DAY_MS).toISOString())) return 'tomorrow';
  return `on ${formatInTimeZone(startsAt, timezone, 'dd MMM')}`;
}

export function reminderEmail(input: ReminderInput): RenderedEmail {
  const time = formatEmailTime(input.startsAt, input.shop.timezone);
  const clock = formatInTimeZone(input.startsAt, input.shop.timezone, 'h:mm a');
  const day = reminderDay(
    input.startsAt,
    input.sentAt ?? new Date().toISOString(),
    input.shop.timezone,
  );
  const when = input.window === '24h' ? `${day} at ${clock}` : `in 1 hour (${clock})`;
  const details: EmailDetail[] = [
    { label: 'Shop', value: input.shop.name },
    ...(input.shop.address ? [{ label: 'Address', value: input.shop.address }] : []),
    { label: 'Time', value: time },
    { label: 'Barber', value: input.staffName },
    { label: 'Services', value: input.services.join(', ') },
    { label: 'Total', value: formatPrice(input.totalPrice) },
  ];
  const { lat, lng } = input.shop;
  return renderEmail({
    subject:
      input.window === '24h'
        ? `Reminder: your booking ${day} at ${clock}`
        : `Reminder: your booking in 1 hour`,
    heading: input.window === '24h' && day !== 'today' ? `See you ${day}` : 'See you soon',
    paragraphs: [
      `Hi ${input.name},`,
      `This is a reminder of your booking at ${input.shop.name} ${when}.`,
    ],
    details,
    button: { label: 'View booking', url: appLink(input.appUrl, '/account/bookings') },
    ...(lat !== null && lng !== null
      ? {
          secondaryLink: {
            label: 'Directions',
            url: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`,
          },
        }
      : {}),
  });
}
