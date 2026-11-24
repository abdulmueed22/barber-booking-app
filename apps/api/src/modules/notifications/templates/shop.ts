import type { RenderedEmail } from '../../../lib/email';
import { appLink, renderEmail } from './layout';

/** Shop status emails (task 8.2). Sent when an admin approves or rejects a shop (task 9.2). */
type ShopEmailInput = { name: string; shopName: string; appUrl: string };

export function shopApprovedEmail({ name, shopName, appUrl }: ShopEmailInput): RenderedEmail {
  return renderEmail({
    subject: `${shopName} is live on Barber Booking`,
    heading: 'Your shop is live',
    paragraphs: [
      `Hi ${name},`,
      `Good news: ${shopName} was approved. Customers can now find it and book appointments.`,
    ],
    button: { label: 'Open my shop', url: appLink(appUrl, '/barber/shop') },
  });
}

export function shopRejectedEmail({
  name,
  shopName,
  appUrl,
  reason,
}: ShopEmailInput & { reason: string | null }): RenderedEmail {
  return renderEmail({
    subject: `${shopName} needs changes before it can go live`,
    heading: 'Your shop needs changes',
    paragraphs: [
      `Hi ${name},`,
      `${shopName} was not approved yet. Please update it and submit it again.`,
    ],
    details: reason ? [{ label: 'Reason', value: reason }] : [],
    button: { label: 'Update my shop', url: appLink(appUrl, '/barber/shop') },
  });
}

export function shopSuspendedEmail({
  name,
  shopName,
  appUrl,
  reason,
}: ShopEmailInput & { reason: string | null }): RenderedEmail {
  return renderEmail({
    subject: `${shopName} has been suspended`,
    heading: 'Your shop is suspended',
    paragraphs: [
      `Hi ${name},`,
      `${shopName} is hidden from customers and cannot take new bookings for now. Your existing bookings stay as they are.`,
    ],
    details: reason ? [{ label: 'Reason', value: reason }] : [],
    button: { label: 'Open my shop', url: appLink(appUrl, '/barber/shop') },
  });
}

export function shopReactivatedEmail({ name, shopName, appUrl }: ShopEmailInput): RenderedEmail {
  return renderEmail({
    subject: `${shopName} is live again`,
    heading: 'Your shop is live again',
    paragraphs: [
      `Hi ${name},`,
      `${shopName} was reactivated. Customers can find it and book appointments again.`,
    ],
    button: { label: 'Open my shop', url: appLink(appUrl, '/barber/shop') },
  });
}
