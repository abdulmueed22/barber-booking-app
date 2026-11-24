import type { RenderedEmail } from '../../../lib/email';
import { renderEmail } from './layout';

/** Password reset (task 2.5 link, sent by email since 8.1). `url` is absolute and holds the token. */
export function passwordResetEmail({ name, url }: { name: string; url: string }): RenderedEmail {
  return renderEmail({
    subject: 'Reset your Barber Booking password',
    heading: 'Reset your password',
    paragraphs: [
      `Hi ${name},`,
      'We got a request to reset your password. The link below works once and expires in 30 minutes.',
      'If you did not ask for this, you can ignore this email. Your password stays the same.',
    ],
    button: { label: 'Choose a new password', url },
  });
}

/** Email verification (task 2.6). `url` is absolute and holds the token; valid 24 hours. */
export function verifyEmail({ name, url }: { name: string; url: string }): RenderedEmail {
  return renderEmail({
    subject: 'Verify your email for Barber Booking',
    heading: 'Verify your email',
    paragraphs: [
      `Hi ${name}, welcome to Barber Booking.`,
      'Please confirm this is your email address. You need a verified email to book appointments. The link expires in 24 hours.',
    ],
    button: { label: 'Verify email', url },
  });
}
