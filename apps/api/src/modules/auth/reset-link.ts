import type { Logger } from 'pino';
import { env } from '../../config/env';
import { logger as defaultLogger } from '../../lib/logger';

export type ResetLink = { to: string; url: string };
export type DeliverResetLink = (link: ResetLink) => Promise<void>;

/**
 * Delivers a password reset link. Until the email service exists (task 8.1), development and
 * test log the link so it can be opened by hand; production never logs it (it holds a live token).
 * Task 8.1 replaces the body with `sendEmail`.
 */
export function createDeliverResetLink(
  log: Logger = defaultLogger,
  nodeEnv: string = env.NODE_ENV,
): DeliverResetLink {
  return (link) => {
    if (nodeEnv === 'production') {
      log.warn(
        { event: 'password_reset_link_not_sent' },
        'No email service yet; reset link not sent',
      );
    } else {
      log.info({ event: 'password_reset_link', to: link.to, url: link.url }, 'Password reset link');
    }
    return Promise.resolve();
  };
}
