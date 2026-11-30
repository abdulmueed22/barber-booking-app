import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
  verifyEmailSchema,
} from '@barber/shared';
import { Router, type RequestHandler } from 'express';
import { db } from '../../db/client';
import { logger } from '../../lib/logger';
import { authenticate, authorize } from '../../middleware/auth';
import { createRateLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import { createAuthController } from './controller';
import { createAuthService, type AuthServiceDeps } from './service';

const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

/** Mounted at /api/v1/auth. A new router (and new rate limiters) per app, so tests stay isolated. */
export function authRoutes(deps: Partial<AuthServiceDeps> = {}): Router {
  const router = Router();
  const controller = createAuthController(createAuthService({ db, logger, ...deps }));

  // NFR-03: 10 attempts per minute per IP. The limiter runs before validation, so every request counts.
  const loginLimiter = createRateLimiter({ windowMs: 60_000, limit: 10 });
  const registerLimiter = createRateLimiter({ windowMs: 60_000, limit: 10 });
  const forgotLimiter = createRateLimiter({ windowMs: 15 * 60_000, limit: 5 });
  const changePasswordLimiter = createRateLimiter({ windowMs: 60_000, limit: 10, byUser: true });
  // Spec 2.6 rule 4: verify 10/min per IP, resend 3 per hour per user.
  const verifyLimiter = createRateLimiter({ windowMs: 60_000, limit: 10 });
  const resendLimiter = createRateLimiter({
    windowMs: 60 * 60_000,
    limit: 3,
    byUser: true,
    message: 'Too many verification emails. Try again in an hour.',
  });

  router.use(noStore);
  router.post(
    '/register',
    registerLimiter,
    validate({ body: registerSchema }),
    controller.register,
  );
  router.post('/login', loginLimiter, validate({ body: loginSchema }), controller.login);
  router.post('/refresh', controller.refresh);
  router.post('/logout', controller.logout);
  router.get('/me', authenticate, controller.me);
  // Task 11.7: admins edit users from /admin/users, not here (decision 2026-11-17).
  router.patch(
    '/me',
    authenticate,
    authorize('customer', 'barber'),
    validate({ body: updateProfileSchema }),
    controller.updateProfile,
  );
  router.post(
    '/forgot-password',
    forgotLimiter,
    validate({ body: forgotPasswordSchema }),
    controller.forgotPassword,
  );
  router.post('/reset-password', validate({ body: resetPasswordSchema }), controller.resetPassword);
  router.post(
    '/change-password',
    authenticate,
    changePasswordLimiter,
    validate({ body: changePasswordSchema }),
    controller.changePassword,
  );
  router.post(
    '/verify-email',
    verifyLimiter,
    validate({ body: verifyEmailSchema }),
    controller.verifyEmail,
  );
  router.post('/resend-verification', authenticate, resendLimiter, controller.resendVerification);
  return router;
}
