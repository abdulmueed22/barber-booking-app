import { describe, expect, it } from 'vitest';
import type { RenderedEmail } from '../../../lib/email';
import type { BookingDetail } from '@barber/shared';
import { passwordResetEmail, verifyEmail } from './auth';
import { bookingEmail, type BookingEmailKind } from './booking';
import { reminderDay, reminderEmail } from './reminder';
import {
  shopApprovedEmail,
  shopReactivatedEmail,
  shopRejectedEmail,
  shopSuspendedEmail,
} from './shop';
import { EMAIL_COLORS, escapeHtml, formatEmailTime, renderEmail } from './layout';

const APP_URL = 'http://localhost:3000';
const EVIL = `<script>alert("x")</script> & Sons`;

function booking(text: string): BookingDetail {
  return {
    id: 'b1',
    status: 'pending',
    startsAt: '2026-12-01T05:30:00.000Z',
    endsAt: '2026-12-01T06:00:00.000Z',
    totalPrice: 1500,
    shop: {
      id: 's1',
      slug: 'fade',
      name: text,
      logoUrl: null,
      city: null,
      area: null,
      timezone: 'Asia/Karachi',
      address: text,
      phone: null,
      lat: null,
      lng: null,
    },
    staff: { id: 'st1', name: text },
    services: [{ serviceId: 'sv1', name: text, price: 1500, durationMin: 30 }],
    canCancel: true,
    canReschedule: true,
    review: null,
    canReview: false,
    note: null,
    cancelReason: text,
    cancelledBy: 'barber',
    cancelledAt: null,
    createdAt: '2026-11-20T00:00:00.000Z',
  };
}

const BOOKING_KINDS: BookingEmailKind[] = [
  'customer_confirmed',
  'customer_requested',
  'customer_moved',
  'customer_cancelled_self',
  'customer_cancelled_by_shop',
  'barber_new',
  'barber_new_request',
  'barber_moved',
  'barber_cancelled_by_customer',
  'barber_cancelled',
];

/** One sample per template, built with hostile text in every free-text field. Later tasks add theirs. */
function samples(name: string): Record<string, RenderedEmail> {
  return {
    passwordReset: passwordResetEmail({ name, url: `${APP_URL}/reset-password?token=abc` }),
    verify: verifyEmail({ name, url: `${APP_URL}/verify-email?token=abc` }),
    ...Object.fromEntries(
      BOOKING_KINDS.map((kind) => [
        kind,
        bookingEmail({
          kind,
          recipientName: name,
          booking: booking(name),
          customerName: name,
          appUrl: APP_URL,
        }),
      ]),
    ),
    shopApproved: shopApprovedEmail({ name, shopName: name, appUrl: APP_URL }),
    shopRejected: shopRejectedEmail({ name, shopName: name, appUrl: APP_URL, reason: name }),
    shopSuspended: shopSuspendedEmail({ name, shopName: name, appUrl: APP_URL, reason: name }),
    shopReactivated: shopReactivatedEmail({ name, shopName: name, appUrl: APP_URL }),
    ...Object.fromEntries(
      (['24h', '1h'] as const).map((window) => [
        `reminder${window}`,
        reminderEmail({
          window,
          name,
          startsAt: '2026-12-01T05:30:00.000Z',
          shop: { name, address: name, timezone: 'Asia/Karachi', lat: 31.5, lng: 74.35 },
          staffName: name,
          services: [name],
          totalPrice: 1500,
          appUrl: APP_URL,
        }),
      ]),
    ),
  };
}

describe('reminderDay', () => {
  it('words the day by the shop-local date', () => {
    const tz = 'Asia/Karachi';
    // Sent 11:00 PM Karachi on 30 Nov.
    const sent = '2026-11-30T18:00:00.000Z';
    expect(reminderDay('2026-11-30T18:30:00.000Z', sent, tz)).toBe('today');
    expect(reminderDay('2026-12-01T05:00:00.000Z', sent, tz)).toBe('tomorrow');
    expect(reminderDay('2026-12-02T05:00:00.000Z', sent, tz)).toBe('on 02 Dec');
  });
});

describe('email templates', () => {
  it('escapes HTML in every field', () => {
    for (const [key, email] of Object.entries(samples(EVIL))) {
      expect(email.html, key).not.toContain('<script>');
      expect(email.html, key).toContain('&lt;script&gt;');
      expect(email.html, key).toContain('&amp; Sons');
    }
    expect(escapeHtml(`a<b>&"'`)).toBe('a&lt;b&gt;&amp;&quot;&#39;');
  });

  it('every template has text, subject and an APP_URL link', () => {
    for (const [key, email] of Object.entries(samples('Ali'))) {
      expect(email.subject.length, key).toBeGreaterThan(0);
      expect(email.text, key).toContain(APP_URL);
      expect(email.html, key).toContain(`href="${APP_URL}/`);
      expect(email.text, key).toContain('You get this email because you have an account');
      expect(email.html, key).toContain('<h1');
    }
  });

  it('formats times in the shop time zone', () => {
    // 05:30 UTC is 10:30 AM in Karachi (UTC+5) and 9:30 AM in Dubai (UTC+4).
    expect(formatEmailTime('2026-12-01T05:30:00.000Z', 'Asia/Karachi')).toBe(
      '01 Dec 2026, 10:30 AM',
    );
    expect(formatEmailTime('2026-12-01T05:30:00.000Z', 'Asia/Dubai')).toBe('01 Dec 2026, 9:30 AM');
  });

  it('booking emails show the time in the shop zone and the price', () => {
    const email = bookingEmail({
      kind: 'customer_confirmed',
      recipientName: 'Ali',
      booking: booking('Fade Studio'),
      customerName: 'Ali',
      appUrl: APP_URL,
    });
    expect(email.text).toContain('01 Dec 2026, 10:30 AM');
    expect(email.text).toContain('PKR 1,500');
  });

  it('uses the brand palette and a 600 px shell', () => {
    const { html } = renderEmail({
      subject: 'S',
      heading: 'H',
      paragraphs: ['P'],
      button: { label: 'Go', url: `${APP_URL}/x` },
    });
    expect(html).toContain('max-width:600px');
    expect(html).toContain(EMAIL_COLORS.button);
    expect(html).not.toContain('<img');
  });
});
