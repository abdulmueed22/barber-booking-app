import { randomUUID } from 'node:crypto';
import type { AdminChatLogDetail, AdminChatLogList, AdminChatStats } from '@barber/shared';
import { eq, inArray } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db } from '../../../db/client';
import { chatMessages, documentChunks } from '../../../db/schema';
import { createFakeLlm, fakeEmbedding } from '../../../lib/llm-fake';
import { logger } from '../../../lib/logger';
import { runDbTests } from '../../../test/db';
import { codeOf } from '../../../test/http';
import { testApp } from '../../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../../test/users';
import { createChatRuntime } from '../../chat/runtime';

const PREFIX = 'test+chat-logs-';
/** A unique word so these rows are found among the dev database's real chat logs. */
const TAG = `zlog${randomUUID().slice(0, 6)}`;
/** Pinned clock: "today" is 2026-11-26 in Asia/Karachi. */
const NOW = new Date('2026-11-26T12:00:00Z');

let admin: TestUser;
let customer: TestUser;
let barber: TestUser;
const sessions: string[] = [];
let chunkId: string;
let ids: Record<'answered' | 'unanswered' | 'up' | 'down' | 'old', string>;

const chat = createChatRuntime({ db, llm: createFakeLlm(), logger });
const app = () => testApp({ chat, now: () => NOW });

async function turn(input: {
  question: string;
  at: string;
  userId?: string | null;
  isUnanswered?: boolean;
  rating?: 1 | -1 | null;
  latencyMs?: number;
  sourceIds?: string[];
}): Promise<string> {
  const sessionId = randomUUID();
  sessions.push(sessionId);
  const at = new Date(input.at);
  const [q] = await db
    .insert(chatMessages)
    .values({
      sessionId,
      userId: input.userId ?? null,
      role: 'user',
      content: input.question,
      createdAt: new Date(at.getTime() - 1000),
    })
    .returning({ id: chatMessages.id });
  const [a] = await db
    .insert(chatMessages)
    .values({
      sessionId,
      userId: input.userId ?? null,
      role: 'assistant',
      content: `Answer to ${input.question}`,
      questionId: q!.id,
      isUnanswered: input.isUnanswered ?? false,
      rating: input.rating ?? null,
      latencyMs: input.latencyMs ?? 1000,
      topScore: 0.7,
      model: 'fake',
      sourceIds: input.sourceIds ?? [],
      createdAt: at,
    })
    .returning({ id: chatMessages.id });
  return a!.id;
}

const list = (query: string) =>
  request(app()).get(`/api/v1/admin/chatbot/logs?q=${TAG}&${query}`).set('Cookie', admin.cookie);

describe.skipIf(!runDbTests)('admin chat logs (real database)', () => {
  beforeAll(async () => {
    admin = await createTestUser(PREFIX, 'admin');
    customer = await createTestUser(PREFIX, 'customer', 'Log Customer');
    barber = await createTestUser(PREFIX, 'barber');
    const [chunk] = await db
      .insert(documentChunks)
      .values({
        sourceType: 'kb',
        sourceId: randomUUID(),
        chunkIndex: 0,
        content: 'x',
        embedding: fakeEmbedding('x'),
        metadata: { title: 'Log FAQ', url: '/help#doc-x' },
      })
      .returning({ id: documentChunks.id });
    chunkId = chunk!.id;
    ids = {
      answered: await turn({
        question: `${TAG} how to book`,
        at: '2026-11-26T08:00:00Z',
        userId: customer.id,
        sourceIds: [chunkId, randomUUID()],
        latencyMs: 800,
      }),
      unanswered: await turn({
        question: `${TAG} home visits 50%_off`,
        at: '2026-11-25T08:00:00Z',
        isUnanswered: true,
        latencyMs: 1200,
      }),
      up: await turn({ question: `${TAG} cancel`, at: '2026-11-24T08:00:00Z', rating: 1 }),
      down: await turn({ question: `${TAG} price`, at: '2026-11-23T08:00:00Z', rating: -1 }),
      // 2026-11-01 19:30 UTC is already 2 Nov in Karachi (UTC+5).
      old: await turn({ question: `${TAG} old`, at: '2026-11-01T19:30:00Z' }),
    };
  });

  afterAll(async () => {
    if (sessions.length)
      await db.delete(chatMessages).where(inArray(chatMessages.sessionId, sessions));
    await db.delete(documentChunks).where(eq(documentChunks.id, chunkId));
    await deleteTestUsers(PREFIX);
  });

  it('lists answers newest first with their question and user (name and role only)', async () => {
    const res = await list('');
    expect(res.status).toBe(200);
    const body = res.body as AdminChatLogList;
    expect(body.data.map((d) => d.id)).toEqual([
      ids.answered,
      ids.unanswered,
      ids.up,
      ids.down,
      ids.old,
    ]);
    expect(body.data[0]).toMatchObject({
      question: `${TAG} how to book`,
      answer: `Answer to ${TAG} how to book`,
      user: { id: customer.id, name: 'Log Customer', role: 'customer' },
      latencyMs: 800,
      model: 'fake',
    });
    expect(JSON.stringify(body.data[0]!.user)).not.toContain('@');
    expect(body.data[1]!.user).toBeNull();
    expect(body.meta.total).toBe(5);
  });

  it.each([
    ['unanswered', 'unanswered'],
    ['up', 'up'],
    ['down', 'down'],
  ] as const)('filter=%s', async (filter, key) => {
    const body = (await list(`filter=${filter}`)).body as AdminChatLogList;
    expect(body.data.map((d) => d.id)).toEqual([ids[key]]);
  });

  it('filter=unrated leaves out rated answers', async () => {
    const body = (await list('filter=unrated')).body as AdminChatLogList;
    expect(body.data.map((d) => d.id)).toEqual([ids.answered, ids.unanswered, ids.old]);
  });

  it('dates are Asia/Karachi days', async () => {
    const body = (await list('from=2026-11-02&to=2026-11-02')).body as AdminChatLogList;
    expect(body.data.map((d) => d.id)).toEqual([ids.old]);
    const bad = await list('from=2026-11-05&to=2026-11-01');
    expect(bad.status).toBe(400);
  });

  it('search escapes % and _', async () => {
    const hit = (
      await request(app())
        .get(`/api/v1/admin/chatbot/logs?q=${encodeURIComponent('50%_off')}`)
        .set('Cookie', admin.cookie)
    ).body as AdminChatLogList;
    expect(hit.data.map((d) => d.id)).toContain(ids.unanswered);
    const miss = (
      await request(app())
        .get(`/api/v1/admin/chatbot/logs?q=${encodeURIComponent(`${TAG} h_me`)}`)
        .set('Cookie', admin.cookie)
    ).body as AdminChatLogList;
    expect(miss.data).toHaveLength(0);
  });

  it('detail lists sources and marks deleted ones; 404 for a question row', async () => {
    const res = await request(app())
      .get(`/api/v1/admin/chatbot/logs/${ids.answered}`)
      .set('Cookie', admin.cookie);
    expect(res.status).toBe(200);
    const detail = res.body as AdminChatLogDetail;
    expect(detail.sources).toEqual([
      { chunkId, title: 'Log FAQ', url: '/help#doc-x', type: 'kb', deleted: false },
      expect.objectContaining({ title: 'Deleted source', deleted: true }),
    ]);
    const [question] = await db
      .select({ id: chatMessages.id })
      .from(chatMessages)
      .where(eq(chatMessages.role, 'user'))
      .limit(1);
    const notAnswer = await request(app())
      .get(`/api/v1/admin/chatbot/logs/${question!.id}`)
      .set('Cookie', admin.cookie);
    expect(notAnswer.status).toBe(404);
    expect(codeOf(notAnswer)).toBe('MESSAGE_NOT_FOUND');
  });

  it('stats count questions, unanswered, thumbs and the median latency of the last 7 days', async () => {
    const res = await request(app())
      .get('/api/v1/admin/chatbot/stats?days=7')
      .set('Cookie', admin.cookie);
    expect(res.status).toBe(200);
    const stats = res.body as AdminChatStats;
    expect(stats.days).toBe(7);
    // Other rows in the dev database may fall inside the window too; ours must all be counted.
    expect(stats.questions).toBeGreaterThanOrEqual(4);
    expect(stats.unanswered).toBeGreaterThanOrEqual(1);
    expect(stats.thumbsUp).toBeGreaterThanOrEqual(1);
    expect(stats.thumbsDown).toBeGreaterThanOrEqual(1);
    expect(stats.medianLatencyMs).not.toBeNull();
    expect(stats.unansweredRate).toBeGreaterThan(0);
    expect(stats.unansweredRate).toBeLessThanOrEqual(1);
    const bad = await request(app())
      .get('/api/v1/admin/chatbot/stats?days=9')
      .set('Cookie', admin.cookie);
    expect(bad.status).toBe(400);
  });

  it.each([
    '/api/v1/admin/chatbot/logs',
    `/api/v1/admin/chatbot/logs/${randomUUID()}`,
    '/api/v1/admin/chatbot/stats',
  ])('%s: 401 guest, 403 customer and barber', async (url) => {
    expect((await request(app()).get(url)).status).toBe(401);
    for (const user of [customer, barber]) {
      const res = await request(app()).get(url).set('Cookie', user.cookie);
      expect(res.status).toBe(403);
      expect(codeOf(res)).toBe('FORBIDDEN');
    }
  });
});
