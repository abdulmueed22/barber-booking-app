import type { HealthResponse } from '@barber/shared';
import { logger } from '../../lib/logger';

export type HealthService = { check(): Promise<HealthResponse> };

export function createHealthService(pingDb: () => Promise<void>): HealthService {
  return {
    async check() {
      try {
        await pingDb();
        return { status: 'ok', db: 'ok' };
      } catch (error) {
        // Message only: never log the connection string.
        logger.warn(
          { message: error instanceof Error ? error.message : 'unknown' },
          'Database ping failed',
        );
        return { status: 'error', db: 'error' };
      }
    },
  };
}
