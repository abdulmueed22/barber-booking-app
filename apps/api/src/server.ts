import { createApp } from './app';
import { env } from './config/env';
import { pool } from './db/client';
import { logger } from './lib/logger';

if (env.NODE_ENV === 'production' && env.EMAIL_PROVIDER === 'console') {
  // Spec 8 §6 Q3: warn, do not fail. Phase 12 sets a real provider.
  logger.warn({ event: 'email_console_in_production' }, 'EMAIL_PROVIDER=console: no email is sent');
}

const server = createApp().listen(env.PORT, () => {
  logger.info(`API listening on :${env.PORT}`);
});

function shutdown(signal: string): void {
  logger.info({ signal }, 'Shutting down');
  server.close(() => {
    pool
      .end()
      .catch((error: unknown) => logger.warn({ error }, 'Error closing database pool'))
      .finally(() => process.exit(0));
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
