import { Router } from 'express';
import { createHealthController } from './controller';
import { createHealthService } from './service';

export function healthRoutes(deps: { pingDb: () => Promise<void> }): Router {
  const router = Router();
  const controller = createHealthController(createHealthService(deps.pingDb));
  router.get('/health', controller.get);
  return router;
}
