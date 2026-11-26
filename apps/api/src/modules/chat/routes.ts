import { chatRatingSchema, chatRequestSchema } from '@barber/shared';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/client';
import { logger } from '../../lib/logger';
import { optionalAuth } from '../../middleware/auth';
import { noStore } from '../../middleware/noStore';
import { createRateLimiter } from '../../middleware/rateLimit';
import { validate } from '../../middleware/validate';
import { createChatService } from './chat-service';
import { createChatController } from './controller';
import type { ChatRuntime } from './runtime';

const messageParamsSchema = z.object({ id: z.uuid() });

/**
 * Mounted at /api/v1/chat (task 10.5). Open to everyone: guests, customers, barbers and admins (FR-BOT-01).
 * 20 questions a minute per user (or per IP for guests); the chatbot only reads data (FR-BOT-08).
 */
export function chatRoutes({ chat }: { chat: ChatRuntime }): Router {
  const controller = createChatController({
    service: createChatService({
      db,
      llm: chat.llm,
      minSimilarity: chat.minSimilarity,
      logger,
    }),
    llm: chat.llm,
    db,
  });
  const router = Router();
  router.use(noStore, optionalAuth);
  router.post(
    '/',
    createRateLimiter({
      windowMs: 60_000,
      limit: 20,
      byUserOrIp: true,
      message: "You're sending messages quickly. Wait a minute and try again.",
    }),
    validate({ body: chatRequestSchema }),
    controller.ask,
  );
  router.post(
    '/messages/:id/rating',
    createRateLimiter({ windowMs: 60_000, limit: 30, byUserOrIp: true }),
    validate({ params: messageParamsSchema, body: chatRatingSchema }),
    controller.rate,
  );
  router.get('/status', createRateLimiter({ windowMs: 60_000, limit: 60 }), controller.status);
  return router;
}

/**
 * Mounted at /api/v1/kb (task 10.7): the documents shown on /help. Public and cached like the shop pages, with no
 * per-IP limit because server components call it from the one Next.js server.
 */
export function kbPublicRoutes({ chat }: { chat: ChatRuntime }): Router {
  const controller = createChatController({
    service: createChatService({ db, llm: chat.llm, minSimilarity: 1, logger }),
    llm: chat.llm,
    db,
  });
  const router = Router();
  router.get('/help', controller.help);
  return router;
}
