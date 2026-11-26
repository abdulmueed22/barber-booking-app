import {
  CHAT_DOWN_MESSAGE,
  type ChatRatingBody,
  type ChatRequest,
  type ChatStatus,
  type ChatStreamEvent,
  type HelpDocument,
} from '@barber/shared';
import type { RequestHandler } from 'express';
import type { Db } from '../../db/client';
import { AppError } from '../../lib/errors';
import type { LlmClients } from '../../lib/llm';
import type { ChatService } from './chat-service';
import { listHelpDocuments } from './repository';

/** Keeps proxies from closing a quiet stream while the model is thinking. */
const PING_MS = 15_000;

/** One SSE frame. JSON never contains a raw newline, so `data:` is a single line. */
export function sseFrame({ event, data }: ChatStreamEvent): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

export function createChatController({
  service,
  llm,
  db,
}: {
  service: ChatService;
  llm: LlmClients;
  db: Db;
}) {
  const ask: RequestHandler = async (req, res) => {
    // Before the stream: plain JSON errors the widget can show.
    if (!llm.enabled) {
      throw new AppError(503, 'CHAT_DISABLED', 'The chatbot is not available on this site yet');
    }
    const status = llm.status();
    if (!status.available) {
      throw new AppError(503, 'CHAT_UNAVAILABLE', CHAT_DOWN_MESSAGE, { reason: status.reason });
    }

    const body = req.body as ChatRequest;
    const controller = new AbortController();
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    // `res` close (not `req`): the request closes as soon as its body is read.
    res.on('close', () => {
      if (!res.writableFinished) controller.abort();
    });
    res.on('error', () => controller.abort());
    const write = (chunk: string) => {
      if (!res.writableEnded && !res.destroyed) res.write(chunk);
    };
    const ping = setInterval(() => write(': ping\n\n'), PING_MS);

    try {
      await service.ask(
        { question: body.question, sessionId: body.sessionId, userId: req.user?.id ?? null },
        { send: (event) => write(sseFrame(event)), signal: controller.signal },
      );
    } catch {
      // `ask` never throws, but a stream must end cleanly whatever happens.
      write(
        sseFrame({
          event: 'error',
          data: { code: 'CHAT_UNAVAILABLE', message: CHAT_DOWN_MESSAGE },
        }),
      );
    } finally {
      clearInterval(ping);
      if (!res.writableEnded) res.end();
    }
  };

  const rate: RequestHandler = async (req, res) => {
    const body = req.body as ChatRatingBody;
    const { id } = req.validated!.params as { id: string };
    res.json(await service.rate(id, body.sessionId, req.user?.id ?? null, body.rating));
  };

  const status: RequestHandler = (_req, res) => {
    const body: ChatStatus = { enabled: llm.enabled, available: llm.status().available };
    res.json(body);
  };

  const help: RequestHandler = async (_req, res) => {
    const rows = await listHelpDocuments(db);
    const body: { data: HelpDocument[] } = {
      data: rows.map((r) => ({
        id: r.id,
        title: r.title,
        content: r.content ?? '',
        updatedAt: r.updatedAt.toISOString(),
      })),
    };
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.json(body);
  };

  return { ask, rate, status, help };
}
