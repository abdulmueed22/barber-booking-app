import { randomUUID } from 'node:crypto';
import {
  CHAT_DOWN_MESSAGE,
  CHAT_FALLBACK_TEXT,
  type ChatSource,
  type HelpDocument,
} from '@barber/shared';
import { and, asc, eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { db } from '../../db/client';
import { chatMessages, documentChunks, kbDocuments, shops } from '../../db/schema';
import { composeLlm, LlmUnavailableError, type ChatProvider, type LlmClients } from '../../lib/llm';
import {
  createFakeLlm,
  fakeChatProvider,
  fakeEmbedding,
  fakeEmbedProvider,
} from '../../lib/llm-fake';
import { logger } from '../../lib/logger';
import { runDbTests } from '../../test/db';
import { codeOf } from '../../test/http';
import { createPublicShop, testApp } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';
import { createChatService } from './chat-service';
import { retrieve } from './retriever';
import { createChatRuntime, type ChatRuntime } from './runtime';

const PREFIX = 'test+chat-';
/** Invented words keep these test documents far from the dev database's real data. */
const CITY = 'Zorbcity';
const MIN = 0.3;

type Frame = { event: string; data: unknown };

function parseSse(text: string): Frame[] {
  return text
    .split('\n\n')
    .filter((block) => block.startsWith('event: '))
    .map((block) => {
      const [eventLine, dataLine] = block.split('\n');
      return {
        event: eventLine!.slice('event: '.length),
        data: JSON.parse(dataLine!.slice('data: '.length)) as unknown,
      };
    });
}
const tokensOf = (frames: Frame[]) =>
  frames
    .filter((f) => f.event === 'token')
    .map((f) => (f.data as { text: string }).text)
    .join('');
const frameOf = <T>(frames: Frame[], event: string) =>
  frames.find((f) => f.event === event)?.data as T | undefined;

function runtimeWith(llm: LlmClients): ChatRuntime {
  return createChatRuntime({ db, llm, logger, minSimilarity: MIN });
}

function ask(
  chat: ChatRuntime,
  body: Record<string, unknown>,
  cookie?: string,
): Promise<request.Response> {
  let req = request(testApp({ chat }))
    .post('/api/v1/chat')
    .buffer(true)
    .parse((res, cb) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (c: string) => (data += c));
      res.on('end', () => cb(null, data));
    });
  if (cookie) req = req.set('Cookie', cookie);
  return req.send(body);
}

async function messagesOf(sessionId: string) {
  return db
    .select()
    .from(chatMessages)
    .where(eq(chatMessages.sessionId, sessionId))
    .orderBy(asc(chatMessages.createdAt));
}

let customer: TestUser;
let other: TestUser;
let kbId: string;
let cheapShop: string;
let priceyShop: string;
let suspendedShop: string;
const sessions: string[] = [];

describe.skipIf(!runDbTests)('POST /api/v1/chat (real database, fake models)', () => {
  const fake = runtimeWith(createFakeLlm());

  beforeAll(async () => {
    customer = await createTestUser(PREFIX, 'customer');
    other = await createTestUser(PREFIX, 'customer');
    // One knowledge base (it replaces any other) and three shops in an invented city.
    await db.delete(documentChunks).where(eq(documentChunks.sourceType, 'kb'));
    await db.delete(kbDocuments);
    const [kb] = await db
      .insert(kbDocuments)
      .values({
        title: 'Zorb FAQ',
        content:
          'Q: How do I zorbify a booking?\nA: Open My bookings and press Zorbify until 2 hours before.',
        status: 'processing',
      })
      .returning({ id: kbDocuments.id });
    kbId = kb!.id;
    await fake.ingest.indexKbDocument(kbId);
    const cheap = await createPublicShop(PREFIX, {
      name: 'Zorb Cheap Cuts',
      city: CITY,
      services: [{ name: 'Zorblax trim', price: 700 }],
    });
    const pricey = await createPublicShop(PREFIX, {
      name: 'Zorb Pricey Cuts',
      city: CITY,
      services: [{ name: 'Zorblax trim', price: 1500 }],
    });
    const hidden = await createPublicShop(PREFIX, {
      name: 'Zorb Hidden Cuts',
      city: CITY,
      services: [{ name: 'Zorblax trim', price: 600 }],
    });
    [cheapShop, priceyShop, suspendedShop] = [cheap.shop.id, pricey.shop.id, hidden.shop.id];
    for (const id of [cheapShop, priceyShop, suspendedShop]) await fake.indexer.syncNow(id);
    // Suspended behind the indexer's back: its chunks still exist but must never be served.
    await db.update(shops).set({ status: 'suspended' }).where(eq(shops.id, suspendedShop));
  });

  afterAll(async () => {
    for (const s of sessions) await db.delete(chatMessages).where(eq(chatMessages.sessionId, s));
    await db.delete(chatMessages).where(eq(chatMessages.userId, customer.id));
    await db.delete(documentChunks).where(eq(documentChunks.sourceType, 'kb'));
    await db.delete(kbDocuments);
    await deleteTestUsers(PREFIX);
  });

  it('answers a KB question with a [1] citation, sources and saved rows', async () => {
    const res = await ask(fake, { question: 'How do I zorbify a booking?' }, customer.cookie);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/event-stream');
    const frames = parseSse(res.body as string);
    expect(frames.map((f) => f.event)[0]).toBe('meta');
    expect(frames.at(-1)!.event).toBe('done');
    expect(tokensOf(frames)).toBe('Based on the sources [1].');
    const sources = frameOf<ChatSource[]>(frames, 'sources')!;
    expect(sources[0]).toEqual({ n: 1, title: 'Zorb FAQ', url: `/help#doc-${kbId}`, type: 'kb' });
    const meta = frameOf<{ sessionId: string; questionId: string }>(frames, 'meta')!;
    sessions.push(meta.sessionId);
    const done = frameOf<{ messageId: string; unanswered: boolean }>(frames, 'done')!;
    expect(done.unanswered).toBe(false);

    const rows = await messagesOf(meta.sessionId);
    expect(rows.map((r) => r.role)).toEqual(['user', 'assistant']);
    expect(rows[0]).toMatchObject({
      id: meta.questionId,
      userId: customer.id,
      content: 'How do I zorbify a booking?',
    });
    expect(rows[1]).toMatchObject({
      id: done.messageId,
      questionId: meta.questionId,
      model: 'fake',
      isUnanswered: false,
      content: 'Based on the sources [1].',
    });
    expect(rows[1]!.sourceIds.length).toBeGreaterThan(0);
    expect(rows[1]!.latencyMs).toBeGreaterThanOrEqual(0);
    expect(rows[1]!.topScore).toBeGreaterThan(MIN);
  });

  it('filters shops by city and price; suspended shops are never returned', async () => {
    const q = 'Zorblax trim shops in Zorbcity';
    const { chunks, relaxed } = await retrieve(db, fakeEmbedding(q), { city: CITY, maxPrice: 900 });
    const shopIds = chunks.filter((c) => c.sourceType === 'shop').map((c) => c.sourceId);
    expect(relaxed).toBeUndefined();
    expect(shopIds).toContain(cheapShop);
    expect(shopIds).not.toContain(priceyShop);
    expect(shopIds).not.toContain(suspendedShop);
    const all = await retrieve(db, fakeEmbedding(q), {});
    expect(all.chunks.map((c) => c.sourceId)).not.toContain(suspendedShop);
  });

  it('relaxes filters that match no shop', async () => {
    const { chunks, relaxed } = await retrieve(db, fakeEmbedding('Zorblax trim'), {
      city: 'Nowhereville',
    });
    expect(relaxed).toEqual({ city: 'Nowhereville' });
    expect(chunks.some((c) => c.sourceType === 'shop')).toBe(true);
  });

  it('an unrelated question gets the fallback and is logged unanswered', async () => {
    const res = await ask(fake, { question: 'Quantum chromodynamics lecture timetable?' });
    const frames = parseSse(res.body as string);
    expect(tokensOf(frames)).toBe(CHAT_FALLBACK_TEXT);
    expect(frameOf<ChatSource[]>(frames, 'sources')).toEqual([
      { n: 1, title: 'Help centre', url: '/help', type: 'kb' },
    ]);
    const meta = frameOf<{ sessionId: string }>(frames, 'meta')!;
    sessions.push(meta.sessionId);
    const [, answer] = await messagesOf(meta.sessionId);
    expect(answer).toMatchObject({ isUnanswered: true, model: null, userId: null });
  });

  it('a NO_ANSWER reply becomes the fallback', async () => {
    const chat = runtimeWith(createFakeLlm({ answer: 'NO_ANSWER' }));
    const res = await ask(chat, { question: 'How do I zorbify a booking?' });
    const frames = parseSse(res.body as string);
    expect(tokensOf(frames)).toBe(CHAT_FALLBACK_TEXT);
    expect(frameOf<{ unanswered: boolean }>(frames, 'done')!.unanswered).toBe(true);
    sessions.push(frameOf<{ sessionId: string }>(frames, 'meta')!.sessionId);
  });

  it('a follow-up sends the previous turns; a foreign session id gets none', async () => {
    const base = createFakeLlm();
    const rewrite = vi.fn(base.rewrite);
    const chat = runtimeWith({ ...base, rewrite });
    const first = parseSse(
      (await ask(chat, { question: 'Tell me about Zorb Cheap Cuts' }, customer.cookie))
        .body as string,
    );
    const sessionId = frameOf<{ sessionId: string }>(first, 'meta')!.sessionId;
    sessions.push(sessionId);
    await ask(chat, { question: 'is it open on Sunday?', sessionId }, customer.cookie);
    const history = rewrite.mock.calls[1]![0].history;
    expect(history.map((h) => h.role)).toEqual(['user', 'assistant']);
    expect(history[0]!.content).toBe('Tell me about Zorb Cheap Cuts');

    await ask(chat, { question: 'and prices?', sessionId }, other.cookie);
    expect(rewrite.mock.calls[2]![0].history).toEqual([]);
  });

  it('validates the question', async () => {
    const long = await ask(fake, { question: 'x'.repeat(501) });
    expect(long.status).toBe(400);
    const empty = await ask(fake, { question: '   ' });
    expect(empty.status).toBe(400);
  });

  it('the 21st message in a minute → 429, counted per user when logged in', async () => {
    const app = testApp({ chat: fake });
    for (let i = 0; i < 20; i += 1) {
      const res = await request(app)
        .post('/api/v1/chat')
        .set('Cookie', customer.cookie)
        .send({ question: '' });
      expect(res.status).toBe(400);
    }
    const limited = await request(app)
      .post('/api/v1/chat')
      .set('Cookie', customer.cookie)
      .send({ question: '' });
    expect(limited.status).toBe(429);
    expect(codeOf(limited)).toBe('RATE_LIMITED');
    // A guest on the same IP has its own budget.
    const guest = await request(app).post('/api/v1/chat').send({ question: '' });
    expect(guest.status).toBe(400);
  });

  it('503 CHAT_DISABLED without a model', async () => {
    const res = await request(testApp()).post('/api/v1/chat').send({ question: 'Hello?' });
    expect(res.status).toBe(503);
    expect(codeOf(res)).toBe('CHAT_DISABLED');
  });

  it('a failing model → error event "the chatbot is down" and no assistant row', async () => {
    const chat = runtimeWith(
      createFakeLlm({
        overrides: {
          streamAnswer: () => Promise.reject(new LlmUnavailableError('quota', 'gemini')),
        },
      }),
    );
    const res = await ask(chat, { question: 'How do I zorbify a booking?' });
    expect(res.status).toBe(200);
    const frames = parseSse(res.body as string);
    expect(frameOf(frames, 'error')).toEqual({
      code: 'CHAT_UNAVAILABLE',
      message: CHAT_DOWN_MESSAGE,
    });
    expect(frames.some((f) => f.event === 'done')).toBe(false);
    const sessionId = frameOf<{ sessionId: string }>(frames, 'meta')!.sessionId;
    sessions.push(sessionId);
    expect((await messagesOf(sessionId)).map((r) => r.role)).toEqual(['user']);
  });

  it('Gemini out of quota → Groq answers (fallback)', async () => {
    const gemini: ChatProvider = {
      ...fakeChatProvider(),
      name: 'gemini',
      model: 'gemini-model',
      complete: () =>
        Promise.reject(Object.assign(new Error('RESOURCE_EXHAUSTED'), { status: 429 })),
    };
    const groq: ChatProvider = {
      ...fakeChatProvider('Groq says [1].'),
      name: 'groq',
      model: 'groq-model',
    };
    const chat = runtimeWith(
      composeLlm({ enabled: true, chat: [gemini, groq], embed: fakeEmbedProvider }),
    );
    const frames = parseSse(
      (await ask(chat, { question: 'How do I zorbify a booking?' })).body as string,
    );
    expect(tokensOf(frames)).toBe('Groq says [1].');
    const sessionId = frameOf<{ sessionId: string }>(frames, 'meta')!.sessionId;
    sessions.push(sessionId);
    expect((await messagesOf(sessionId))[1]!.model).toBe('groq-model');
  });

  it('breaker open → 503 CHAT_UNAVAILABLE at once and /chat/status says so', async () => {
    const base = createFakeLlm();
    const streamAnswer = vi.fn(base.streamAnswer);
    const down = runtimeWith({
      ...base,
      streamAnswer,
      status: () => ({ available: false, reason: 'quota' }),
    });
    const res = await request(testApp({ chat: down }))
      .post('/api/v1/chat')
      .send({ question: 'Hello?' });
    expect(res.status).toBe(503);
    expect(codeOf(res)).toBe('CHAT_UNAVAILABLE');
    expect(res.body).toMatchObject({
      error: { message: CHAT_DOWN_MESSAGE, details: { reason: 'quota' } },
    });
    expect(streamAnswer).not.toHaveBeenCalled();
    const status = await request(testApp({ chat: down })).get('/api/v1/chat/status');
    expect(status.body).toEqual({ enabled: true, available: false });
    const ok = await request(testApp({ chat: fake })).get('/api/v1/chat/status');
    expect(ok.body).toEqual({ enabled: true, available: true });
    expect(ok.headers['cache-control']).toContain('no-store');
  });

  it('after repeated chat failures the rest of the site still answers', async () => {
    const broken = runtimeWith(
      createFakeLlm({
        overrides: { embedQuery: () => Promise.reject(new Error('socket hang up')) },
      }),
    );
    const app = testApp({ chat: broken });
    for (let i = 0; i < 5; i += 1) {
      const res = await request(app).post('/api/v1/chat').send({ question: 'Hello there?' });
      expect(res.status).toBe(200);
      const frames = parseSse(res.text);
      expect(frameOf(frames, 'error')).toBeDefined();
      sessions.push(frameOf<{ sessionId: string }>(frames, 'meta')!.sessionId);
    }
    expect((await request(app).get('/api/v1/health')).status).toBe(200);
    expect((await request(app).get('/api/v1/shops')).status).toBe(200);
  });

  it('a closed chat saves no answer', async () => {
    const controller = new AbortController();
    const base = createFakeLlm();
    const service = createChatService({
      db,
      llm: {
        ...base,
        streamAnswer: async (input, signal) => {
          const s = await base.streamAnswer(input, signal);
          controller.abort();
          return s;
        },
      },
      minSimilarity: MIN,
      logger,
    });
    const sessionId = randomUUID();
    sessions.push(sessionId);
    const result = await service.ask(
      { question: 'How do I zorbify a booking?', sessionId, userId: null },
      { send: () => undefined, signal: controller.signal },
    );
    expect(result).toBeNull();
    expect((await messagesOf(sessionId)).map((r) => r.role)).toEqual(['user']);
  });

  it('logs never contain the question text', async () => {
    const warn = vi.fn();
    const error = vi.fn();
    const service = createChatService({
      db,
      llm: createFakeLlm({
        overrides: {
          rewrite: () => Promise.reject(new LlmUnavailableError('overloaded', 'gemini')),
        },
      }),
      minSimilarity: MIN,
      logger: { warn, error },
    });
    const sessionId = randomUUID();
    sessions.push(sessionId);
    await service.ask(
      { question: 'my secret phone is 03001234567', sessionId, userId: null },
      { send: () => undefined, signal: new AbortController().signal },
    );
    expect(warn).toHaveBeenCalledOnce();
    expect(JSON.stringify([warn.mock.calls, error.mock.calls])).not.toContain('03001234567');
  });

  describe('rating', () => {
    let sessionId: string;
    let answerId: string;
    let questionId: string;

    beforeAll(async () => {
      const frames = parseSse(
        (await ask(fake, { question: 'How do I zorbify a booking?' }, customer.cookie))
          .body as string,
      );
      sessionId = frameOf<{ sessionId: string }>(frames, 'meta')!.sessionId;
      questionId = frameOf<{ questionId: string }>(frames, 'meta')!.questionId;
      answerId = frameOf<{ messageId: string }>(frames, 'done')!.messageId;
      sessions.push(sessionId);
    });

    const rate = (id: string, body: object, cookie?: string) => {
      const req = request(testApp({ chat: fake })).post(`/api/v1/chat/messages/${id}/rating`);
      return (cookie ? req.set('Cookie', cookie) : req).send(body);
    };

    it('rates an own answer, then clears it', async () => {
      const up = await rate(answerId, { sessionId, rating: 1 }, customer.cookie);
      expect(up.status).toBe(200);
      expect(up.body).toEqual({ id: answerId, rating: 1 });
      const [row] = await db
        .select({ rating: chatMessages.rating })
        .from(chatMessages)
        .where(eq(chatMessages.id, answerId));
      expect(row!.rating).toBe(1);
      const clear = await rate(answerId, { sessionId, rating: null }, customer.cookie);
      expect(clear.body).toEqual({ id: answerId, rating: null });
    });

    it('another session or another user → 404', async () => {
      const wrongSession = await rate(
        answerId,
        { sessionId: randomUUID(), rating: -1 },
        customer.cookie,
      );
      expect(wrongSession.status).toBe(404);
      expect(codeOf(wrongSession)).toBe('MESSAGE_NOT_FOUND');
      const wrongUser = await rate(answerId, { sessionId, rating: -1 }, other.cookie);
      expect(wrongUser.status).toBe(404);
      const guest = await rate(answerId, { sessionId, rating: -1 });
      expect(guest.status).toBe(404);
    });

    it('a question row → 400 NOT_RATABLE; a bad rating → 400', async () => {
      const res = await rate(questionId, { sessionId, rating: 1 }, customer.cookie);
      expect(res.status).toBe(400);
      expect(codeOf(res)).toBe('NOT_RATABLE');
      const bad = await rate(answerId, { sessionId, rating: 5 }, customer.cookie);
      expect(bad.status).toBe(400);
    });
  });

  it('GET /kb/help lists only indexed documents shown on /help', async () => {
    const [hidden] = await db
      .insert(kbDocuments)
      .values([{ title: 'Zorb hidden', content: 'x', status: 'indexed', showInHelp: false }])
      .returning({ id: kbDocuments.id });
    const res = await request(testApp()).get('/api/v1/kb/help');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=60');
    const ids = (res.body as { data: HelpDocument[] }).data.map((d) => d.id);
    expect(ids).toContain(kbId);
    expect(ids).not.toContain(hidden!.id);
    await db.delete(kbDocuments).where(and(eq(kbDocuments.id, hidden!.id)));
  });
});
