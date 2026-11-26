import { z } from 'zod';
import { CHAT_QUESTION_MAX } from './constants';

/** `POST /api/v1/chat` body (task 10.5). */
export const chatRequestSchema = z
  .object({
    question: z
      .string('Type a question')
      .trim()
      .min(1, 'Type a question')
      .max(CHAT_QUESTION_MAX, `Use at most ${CHAT_QUESTION_MAX} characters`),
    sessionId: z.uuid().optional(),
  })
  .strict();
export type ChatRequest = z.output<typeof chatRequestSchema>;

/** `POST /api/v1/chat/messages/:id/rating`. `null` clears the rating. */
export const chatRatingSchema = z
  .object({
    sessionId: z.uuid(),
    rating: z.union([z.literal(1), z.literal(-1), z.null()]),
  })
  .strict();
export type ChatRatingBody = z.output<typeof chatRatingSchema>;
