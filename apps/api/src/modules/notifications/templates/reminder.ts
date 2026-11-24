import { formatPrice } from '@barber/shared';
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
};

export function reminderEmail(input: ReminderInput): RenderedEmail {
  const time = formatEmailTime(input.startsAt, input.shop.timezone);
  const when = input.window === '24h' ? `tomorrow at ${time}` : `in 1 hour (${time})`;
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
        ? `Reminder: your booking tomorrow at ${time}`
        : `Reminder: your booking in 1 hour`,
    heading: input.window === '24h' ? 'See you tomorrow' : 'See you soon',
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
