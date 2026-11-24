import type { EmailSender } from '../../lib/email';
import { passwordResetEmail } from '../notifications/templates/auth';

export type ResetLink = { to: string; name: string; url: string };
export type DeliverResetLink = (link: ResetLink) => Promise<void>;

/**
 * Emails a password reset link (task 8.1). The `console` provider logs the text outside production, so the
 * link can still be opened by hand in development; production never logs the body (it holds a live token).
 */
export function createDeliverResetLink(sender: EmailSender): DeliverResetLink {
  return (link) =>
    sender.send({ to: link.to, ...passwordResetEmail({ name: link.name, url: link.url }) });
}
