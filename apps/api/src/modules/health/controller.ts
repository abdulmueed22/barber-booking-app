import type { RequestHandler } from 'express';
import type { HealthService } from './service';

export function createHealthController(service: HealthService): { get: RequestHandler } {
  return {
    get: async (_req, res) => {
      const result = await service.check();
      res
        .set('Cache-Control', 'no-store')
        .status(result.status === 'ok' ? 200 : 503)
        .json(result);
    },
  };
}
