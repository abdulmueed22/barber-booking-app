import { formatPrice, type BookingDetail } from '@barber/shared';
import type { RenderedEmail } from '../../../lib/email';
import { appLink, formatEmailTime, renderEmail, type EmailDetail } from './layout';

/**
 * Booking emails (task 8.2), one per row of the spec's who-hears-what matrix. Customer emails link to
 * `/account/bookings`, barber emails to `/barber/bookings`. Barber emails name the customer only (rule 3).
 */
export type BookingEmailKind =
  /** Customer: booked at an auto-confirm shop, or the barber confirmed. */
  | 'customer_confirmed'
  /** Customer: booked at a manual-confirm shop. */
  | 'customer_requested'
  | 'customer_moved'
  /** Customer: their own cancellation (receipt). */
  | 'customer_cancelled_self'
  /** Customer: the shop (or an admin) cancelled; includes the reason. */
  | 'customer_cancelled_by_shop'
  | 'barber_new'
  | 'barber_new_request'
  | 'barber_moved'
  | 'barber_cancelled_by_customer'
  /** Barber: someone other than the barber or customer (admin, system) cancelled. */
  | 'barber_cancelled';

export type BookingEmailInput = {
  kind: BookingEmailKind;
  recipientName: string;
  booking: BookingDetail;
  /** Shown to the barber; never their email or phone. */
  customerName: string | null;
  appUrl: string;
};

const STATUS_LABELS: Record<BookingDetail['status'], string> = {
  pending: 'Pending confirmation',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  no_show: 'No-show',
};

type Copy = { subject: string; heading: string; lead: string };

function copyFor(kind: BookingEmailKind, b: BookingDetail, customer: string): Copy {
  const shop = b.shop.name;
  const time = formatEmailTime(b.startsAt, b.shop.timezone);
  switch (kind) {
    case 'customer_confirmed':
      return {
        subject: `Booking confirmed at ${shop}`,
        heading: 'Booking confirmed',
        lead: `Your booking at ${shop} on ${time} is confirmed. See you there.`,
      };
    case 'customer_requested':
      return {
        subject: `Booking request received by ${shop}`,
        heading: 'Booking request received',
        lead: `${shop} will confirm your booking for ${time}. We will email you when they do.`,
      };
    case 'customer_moved':
      return {
        subject: `Booking moved: ${shop}, ${time}`,
        heading: 'Booking moved',
        lead:
          b.status === 'pending'
            ? `Your booking at ${shop} is now on ${time}, awaiting confirmation from the shop.`
            : `Your booking at ${shop} is now on ${time}.`,
      };
    case 'customer_cancelled_self':
      return {
        subject: `You cancelled your booking at ${shop}`,
        heading: 'Booking cancelled',
        lead: `You cancelled your booking at ${shop} on ${time}.`,
      };
    case 'customer_cancelled_by_shop':
      return {
        subject: `Your booking at ${shop} was cancelled`,
        heading: 'Your booking was cancelled',
        lead: `${shop} cancelled your booking on ${time}. We are sorry for the trouble.`,
      };
    case 'barber_new':
      return {
        subject: `New booking: ${customer}, ${time}`,
        heading: 'New booking',
        lead: `${customer} booked ${time}. It is confirmed.`,
      };
    case 'barber_new_request':
      return {
        subject: `New booking request: please confirm (${time})`,
        heading: 'New booking request',
        lead: `${customer} asked for ${time}. Please confirm or cancel it.`,
      };
    case 'barber_moved':
      return {
        subject: `Booking moved: ${customer}, ${time}`,
        heading: 'Booking moved',
        lead:
          b.status === 'pending'
            ? `${customer} moved their booking to ${time}. Please confirm the new time.`
            : `${customer} moved their booking to ${time}.`,
      };
    case 'barber_cancelled_by_customer':
      return {
        subject: `Booking cancelled by customer: ${customer}, ${time}`,
        heading: 'Booking cancelled by customer',
        lead: `${customer} cancelled their booking on ${time}. The time is free again.`,
      };
    case 'barber_cancelled':
      return {
        subject: `Booking cancelled: ${customer}, ${time}`,
        heading: 'Booking cancelled',
        lead: `The booking of ${customer} on ${time} was cancelled. The time is free again.`,
      };
  }
}

export function bookingEmail(input: BookingEmailInput): RenderedEmail {
  const { kind, booking: b } = input;
  const forBarber = kind.startsWith('barber_');
  const customer = input.customerName ?? 'A customer';
  const copy = copyFor(kind, b, customer);

  const details: EmailDetail[] = [
    ...(forBarber
      ? [{ label: 'Customer', value: customer }]
      : [{ label: 'Shop', value: b.shop.name }]),
    { label: 'Services', value: b.services.map((s) => s.name).join(', ') },
    { label: 'Barber', value: b.staff.name },
    { label: 'Time', value: formatEmailTime(b.startsAt, b.shop.timezone) },
    { label: 'Total', value: formatPrice(b.totalPrice) },
    { label: 'Status', value: STATUS_LABELS[b.status] },
  ];
  const showReason =
    (kind === 'customer_cancelled_by_shop' || kind === 'barber_cancelled') && b.cancelReason;
  if (showReason) details.push({ label: 'Reason', value: b.cancelReason ?? '' });

  return renderEmail({
    subject: copy.subject,
    heading: copy.heading,
    paragraphs: [`Hi ${input.recipientName},`, copy.lead],
    details,
    button: forBarber
      ? {
          label: kind === 'barber_new_request' ? 'Review request' : 'Open bookings',
          url: appLink(input.appUrl, '/barber/bookings'),
        }
      : { label: 'View my bookings', url: appLink(input.appUrl, '/account/bookings') },
  });
}
