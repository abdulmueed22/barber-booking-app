import { randomUUID } from 'node:crypto';
import {
  CHAT_DOWN_MESSAGE,
  CHAT_FALLBACK_TEXT,
  CHAT_HISTORY_TURNS,
  type ChatSource,
  type ChatStreamEvent,
} from '@barber/shared';
import type { Logger } from 'pino';
import type { Db } from '../../db/client';
import { LlmUnavailableError, type LlmClients } from '../../lib/llm';
import { ANSWER_SYSTEM, NO_ANSWER, answerPrompt, citedSources, groupSources } from './prompts';
import {
  findOwnMessage,
  insertAssistantMessage,
  insertUserMessage,
  loadHistory,
  setMessageRating,
} from './repository';
import { retrieve } from './retriever';
import { AppError } from '../../lib/errors';

/**
 * The answer pipeline of `POST /chat` (task 10.5, ARCHITECTURE §11): history → rewrite + filters (one call) →
 * embed → filtered vector search → fallback below the threshold → streamed answer with [n] citations → sources →
 * saved to `chat_messages`. Every provider failure becomes one `error` event ("the chatbot is down"); nothing here
 * can crash the process or another route.
 */

const HELP_SOURCE: ChatSource = { n: 1, title: 'Help centre', url: '/help', type: 'kb' };
/** Characters held back to spot a NO_ANSWER reply before anything is streamed. */
const SENTINEL_BUFFER = 12;

export type ChatSink = {
  send: (event: ChatStreamEvent) => void;
  /** Aborted when the visitor closes the chat. */
  signal: AbortSignal;
};

export type ChatServiceDeps = {
  db: Db;
  llm: LlmClients;
  minSimilarity: number;
  logger: Pick<Logger, 'warn' | 'error'>;
  /** false (eval script): answer without writing chat_messages. */
  persist?: boolean;
  now?: () => number;
};

export type AskResult = {
  answer: string;
  sources: ChatSource[];
  unanswered: boolean;
  topScore: number | null;
  latencyMs: number;
  model: string | null;
};

const words = (text: string) => text.split(/(?<= )/);

export function createChatService({
  db,
  llm,
  minSimilarity,
  logger,
  persist = true,
  now = Date.now,
}: ChatServiceDeps) {
  async function ask(
    input: { question: string; sessionId?: string | undefined; userId: string | null },
    sink: ChatSink,
  ): Promise<AskResult | null> {
    const started = now();
    const sessionId = input.sessionId ?? randomUUID();
    const { signal } = sink;
    let questionId: string = randomUUID();
    let stage = 'history';

    try {
      const history = persist
        ? await loadHistory(db, sessionId, input.userId, CHAT_HISTORY_TURNS)
        : [];
      if (persist) {
        questionId = await insertUserMessage(db, {
          sessionId,
          userId: input.userId,
          content: input.question,
        });
      }
      sink.send({ event: 'meta', data: { sessionId, questionId } });

      stage = 'rewrite';
      const { standaloneQuestion, filters } = await llm.rewrite(
        { question: input.question, history },
        signal,
      );
      stage = 'embed';
      const embedding = await llm.embedQuery(standaloneQuestion, signal);
      stage = 'retrieve';
      const { chunks, relaxed } = await retrieve(db, embedding, filters);
      const topScore = chunks[0]?.score ?? null;

      let answer = '';
      let sources: ChatSource[];
      let unanswered = false;
      let model: string | null = null;

      const streamFallback = () => {
        unanswered = true;
        answer = CHAT_FALLBACK_TEXT;
        for (const text of words(answer)) sink.send({ event: 'token', data: { text } });
        return [HELP_SOURCE];
      };

      if (topScore === null || topScore < minSimilarity) {
        sources = streamFallback();
      } else {
        stage = 'answer';
        const promptSources = groupSources(chunks);
        const stream = await llm.streamAnswer(
          {
            system: ANSWER_SYSTEM,
            prompt: answerPrompt({
              question: standaloneQuestion,
              sources: promptSources,
              relaxedFilters: relaxed,
            }),
          },
          signal,
        );
        model = stream.model;
        let buffer = '';
        let decided = false;
        let noAnswer = false;
        for await (const text of stream.tokens) {
          if (signal.aborted) return null;
          if (decided) {
            answer += text;
            sink.send({ event: 'token', data: { text } });
            continue;
          }
          buffer += text;
          if (buffer.length < SENTINEL_BUFFER) continue;
          decided = true;
          if (buffer.trimStart().startsWith(NO_ANSWER)) {
            noAnswer = true;
            break;
          }
          answer = buffer;
          sink.send({ event: 'token', data: { text: buffer } });
        }
        if (!decided) {
          // A short reply that never filled the buffer.
          if (buffer.trimStart().startsWith(NO_ANSWER) || !buffer.trim()) noAnswer = true;
          else {
            answer = buffer;
            sink.send({ event: 'token', data: { text: buffer } });
          }
        }
        sources = noAnswer ? streamFallback() : citedSources(answer, promptSources);
      }
      if (signal.aborted) return null;

      const latencyMs = now() - started;
      sink.send({ event: 'sources', data: sources });
      let messageId: string = randomUUID();
      if (persist) {
        stage = 'save';
        messageId = await insertAssistantMessage(db, {
          sessionId,
          userId: input.userId,
          questionId,
          content: answer,
          sourceIds: chunks.map((c) => c.id),
          topScore,
          latencyMs,
          model,
          isUnanswered: unanswered,
        });
      }
      sink.send({ event: 'done', data: { messageId, unanswered } });
      return { answer, sources, unanswered, topScore, latencyMs, model };
    } catch (error) {
      if (signal.aborted) return null;
      if (error instanceof LlmUnavailableError) {
        logger.warn(
          { sessionId, questionId, stage, provider: error.provider, reason: error.reason },
          'chat_unavailable',
        );
      } else {
        // Never the question text or the answer (ARCHITECTURE §5).
        logger.error(
          { sessionId, questionId, stage, err: error instanceof Error ? error.name : typeof error },
          'chat_failed',
        );
      }
      sink.send({ event: 'error', data: { code: 'CHAT_UNAVAILABLE', message: CHAT_DOWN_MESSAGE } });
      return null;
    }
  }

  /** Thumbs up/down on an own assistant message; `null` clears. */
  async function rate(
    id: string,
    sessionId: string,
    userId: string | null,
    rating: 1 | -1 | null,
  ): Promise<{ id: string; rating: 1 | -1 | null }> {
    const message = await findOwnMessage(db, id, sessionId, userId);
    if (!message) throw new AppError(404, 'MESSAGE_NOT_FOUND', 'Message not found');
    if (message.role !== 'assistant') {
      throw new AppError(400, 'NOT_RATABLE', 'Only answers can be rated');
    }
    await setMessageRating(db, id, rating);
    return { id, rating };
  }

  return { ask, rate };
}

export type ChatService = ReturnType<typeof createChatService>;
