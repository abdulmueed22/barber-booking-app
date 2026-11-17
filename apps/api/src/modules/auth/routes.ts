import { loginSchema, registerSchema } from '@barber/shared';
import { Router, type RequestHandler } from 'express';
import { db } from '../../db/client';
import { logger } from '../../lib/logger';
import { authenticate } from '../../middleware/auth';
import { validate } from '../../middleware/validate';
import { createAuthController } from './controller';
import { createAuthService, type AuthServiceDeps } from './service';

const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

/** Mounted at /api/v1/auth. A new router (and new rate limiters) per app, so tests stay isolated. */
export function authRoutes(deps: AuthServiceDeps = { db, logger }): Router {
  const router = Router();
  const controller = createAuthController(createAuthService(deps));

  router.use(noStore);
  router.post('/register', validate({ body: registerSchema }), controller.register);
  router.post('/login', validate({ body: loginSchema }), controller.login);
  router.post('/refresh', controller.refresh);
  router.post('/logout', controller.logout);
  router.get('/me', authenticate, controller.me);
  return router;
}
