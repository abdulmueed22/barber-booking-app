import { createApp, envEmailSender } from './app';
import { env } from './config/env';
import { db, pingDb, pool } from './db/client';
import { logger } from './lib/logger';
import { createNotifier } from './modules/notifications/notifier';

const DRAIN_TIMEOUT_MS = 5_000;

if (env.NODE_ENV === 'production' && env.EMAIL_PROVIDER === 'console') {
  // Spec 8 §6 Q3: warn, do not fail. Phase 12 sets a real provider.
  logger.warn({ event: 'email_console_in_production' }, 'EMAIL_PROVIDER=console: no email is sent');
}

// Phase 8: real notification side effects. Tests build apps without them (no-op events).
const notifier = createNotifier({ db, email: envEmailSender(), appUrl: env.APP_URL, logger });

const server = createApp({
  pingDb,
  bookingEvents: notifier.bookingEvents,
  reviewEvents: notifier.reviewEvents,
  shopEvents: notifier.shopEvents,
}).listen(env.PORT, () => {
  logger.info(`API listening on :${env.PORT}`);
});

function shutdown(signal: string): void {
  logger.info({ signal }, 'Shutting down');
  server.close(() => {
    // Let queued emails finish (max 5 s) before the pool closes.
    Promise.race([
      notifier.drain(),
      new Promise((resolve) => setTimeout(resolve, DRAIN_TIMEOUT_MS)),
    ])
      .then(() => pool.end())
      .catch((error: unknown) => logger.warn({ error }, 'Error closing database pool'))
      .finally(() => process.exit(0));
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
