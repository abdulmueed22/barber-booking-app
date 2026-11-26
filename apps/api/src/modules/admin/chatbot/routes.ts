import {
  adminChatLogQuerySchema,
  adminChatStatsQuerySchema,
  adminIdParamsSchema,
  adminKbListQuerySchema,
  KB_MAX_BYTES,
  updateKbDocumentSchema,
} from '@barber/shared';
import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import { db } from '../../../db/client';
import { AppError } from '../../../lib/errors';
import { validate } from '../../../middleware/validate';
import type { ChatRuntime } from '../../chat/runtime';
import { createAdminChatbotController } from './controller';
import { createAdminChatbotService } from './service';

/** One file in memory, at most 2 MB, on this route only. Multer errors become the API error shape. */
function singleKbFile(): RequestHandler {
  const handler = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: KB_MAX_BYTES, files: 1, fields: 5 },
  }).single('file');
  return (req, res, next) => {
    handler(req, res, (error: unknown) => {
      if (!error) {
        next();
        return;
      }
      if (error instanceof multer.MulterError) {
        next(
          error.code === 'LIMIT_FILE_SIZE'
            ? new AppError(413, 'KB_FILE_TOO_LARGE', 'The file is larger than 2 MB')
            : new AppError(400, 'VALIDATION_ERROR', 'Send one file in the "file" field'),
        );
        return;
      }
      next(error);
    });
  };
}

/** Mounted at /api/v1/admin/chatbot (tasks 10.4, 10.8). The admin router already checked the session and role. */
export function adminChatbotRoutes({
  chat,
  now,
}: {
  chat: ChatRuntime;
  now?: (() => Date) | undefined;
}): Router {
  const controller = createAdminChatbotController(
    createAdminChatbotService({ db, chat, ...(now ? { now } : {}) }),
  );
  const params = validate({ params: adminIdParamsSchema });
  const router = Router();
  router.get('/kb', validate({ query: adminKbListQuerySchema }), controller.list);
  router.post('/kb', singleKbFile(), controller.upload);
  router.get('/kb/:id', params, controller.detail);
  router.patch(
    '/kb/:id',
    validate({ params: adminIdParamsSchema, body: updateKbDocumentSchema }),
    controller.update,
  );
  router.post('/kb/:id/reindex', params, controller.reindex);
  router.delete('/kb/:id', params, controller.remove);
  router.post('/reindex-shops', controller.reindexShops);
  router.get('/stats', validate({ query: adminChatStatsQuerySchema }), controller.stats);
  router.get('/logs', validate({ query: adminChatLogQuerySchema }), controller.logs);
  router.get('/logs/:id', params, controller.log);
  return router;
}
