import { uploadSignatureSchema, type UploadSignatureBody } from '@barber/shared';
import { Router, type RequestHandler } from 'express';
import { db } from '../../db/client';
import type { ImageStore } from '../../lib/cloudinary';
import { authenticate, authorize } from '../../middleware/auth';
import { noStore } from '../../middleware/noStore';
import { createRateLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import { createUploadService } from './service';

/** Mounted at /api/v1/uploads. Barber only in Phase 3 (spec §6 question 2). */
export function uploadRoutes({ imageStore }: { imageStore: ImageStore }): Router {
  const router = Router();
  const service = createUploadService({ db, imageStore });
  const signLimiter = createRateLimiter({
    windowMs: 60_000,
    limit: 30,
    message: 'Too many uploads. Try again in a minute.',
    byUser: true,
  });

  const sign: RequestHandler = async (req, res) => {
    const { purpose } = req.body as UploadSignatureBody;
    res.json(await service.sign(req.user!.id, purpose));
  };

  router.post(
    '/signature',
    authenticate,
    authorize('barber'),
    noStore,
    signLimiter,
    validate({ body: uploadSignatureSchema }),
    sign,
  );
  return router;
}
