import { createApp, envEmailSender } from './app';
import { env } from './config/env';
import { db, pingDb, pool } from './db/client';
import { logger } from './lib/logger';
import cron from 'node-cron';
import { createReminderService } from './modules/jobs/reminders-service';
import { createNotifier } from './modules/notifications/notifier';
import { createLlm } from './lib/llm';
import { createChatRuntime } from './modules/chat/runtime';

const DRAIN_TIMEOUT_MS = 5_000;

if (env.NODE_ENV === 'production' && env.EMAIL_PROVIDER === 'console') {
  // Spec 8 §6 Q3: warn, do not fail. Phase 12 sets a real provider.
  logger.warn({ event: 'email_console_in_production' }, 'EMAIL_PROVIDER=console: no email is sent');
}

// Phase 8: real notification side effects. Tests build apps without them (no-op events).
const notifier = createNotifier({ db, email: envEmailSender(), appUrl: env.APP_URL, logger });

// Phase 10: the chatbot. Missing keys give a disabled chatbot (503), never a failed start (NFR-12).
const chat = createChatRuntime({
  db,
  llm: createLlm(env, logger),
  logger,
  minSimilarity: env.CHAT_MIN_SIMILARITY,
});

const server = createApp({
  pingDb,
  chat,
  bookingEvents: notifier.bookingEvents,
  reviewEvents: notifier.reviewEvents,
  shopEvents: notifier.shopEvents,
}).listen(env.PORT, () => {
  logger.info(`API listening on :${env.PORT}`);
});

// Task 8.4: in development only, run the reminder job every 15 minutes in-process (no HTTP, no secret).
// Production uses .github/workflows/cron.yml; tests never start this file.
const localCron =
  env.ENABLE_LOCAL_CRON === '1' && env.NODE_ENV === 'development'
    ? (() => {
        const reminders = createReminderService({
          db,
          email: envEmailSender(),
          appUrl: env.APP_URL,
          logger,
        });
        logger.info({ event: 'local_cron_enabled' }, 'Reminder job runs every 15 minutes');
        return cron.schedule('*/15 * * * *', () => {
          reminders.run().catch((error: unknown) => {
            logger.error(
              {
                event: 'reminder_run_failed',
                err: error instanceof Error ? error.name : typeof error,
              },
              'reminder_run_failed',
            );
          });
        });
      })()
    : undefined;

function shutdown(signal: string): void {
  logger.info({ signal }, 'Shutting down');
  void localCron?.stop();
  server.close(() => {
    // Let queued emails finish (max 5 s) before the pool closes.
    Promise.race([
      Promise.all([notifier.drain(), chat.indexer.drain(DRAIN_TIMEOUT_MS)]),
      new Promise((resolve) => setTimeout(resolve, DRAIN_TIMEOUT_MS)),
    ])
      .then(() => pool.end())
      .catch((error: unknown) => logger.warn({ error }, 'Error closing database pool'))
      .finally(() => process.exit(0));
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
