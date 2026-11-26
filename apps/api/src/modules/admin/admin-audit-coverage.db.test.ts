import { randomUUID } from 'node:crypto';
import type { AdminAction } from '@barber/shared';
import { ADMIN_ACTIONS } from '@barber/shared';
import { and, eq, like } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { db, pool } from '../../db/client';
import {
  adminLogs,
  categories,
  cities,
  documentChunks,
  kbDocuments,
  shopPhotos,
} from '../../db/schema';
import { createFakeLlm } from '../../lib/llm-fake';
import { logger } from '../../lib/logger';
import { createChatRuntime, disabledChatRuntime, type ChatRuntime } from '../chat/runtime';
import { runDbTests } from '../../test/db';
import { insertTestReview } from '../../test/reviews';
import { createPublicShop, testApp } from '../../test/shops';
import { createTestUser, deleteTestUsers, type TestUser } from '../../test/users';

const PREFIX = 'test+admin-audit-';
const CITY = `Auditville ${randomUUID().slice(0, 8)}`;
const TAG = `Zaud${randomUUID().slice(0, 6)}`;

let admin: TestUser;
let author: TestUser;

type Call = {
  method: 'post' | 'patch' | 'delete';
  path: string;
  body: object;
  /** Multipart upload instead of a JSON body (Phase 10 knowledge base). */
  file?: { name: string; content: string };
  /** Another chatbot runtime (e.g. a disabled one) for this call. */
  chat?: ChatRuntime;
};
type Case = {
  action: AdminAction;
  /** Creates the target and returns a call that succeeds. */
  setup: () => Promise<Call>;
  /** A call on the same kind of target that the API rejects (4xx). */
  reject: () => Promise<Call>;
};

/** Fake models; `reindexAll` is stubbed so the dev database's real shops are never indexed by this test. */
const chat = createChatRuntime({ db, llm: createFakeLlm(), logger });
chat.indexer.reindexAll = () => Promise.resolve(0);

/** Runs the call, then waits for background indexing (the KB replace is logged there). */
const call = async (c: Call) => {
  const runtime = c.chat ?? chat;
  const req = request(testApp({ chat: runtime }))
    [c.method](`/api/v1/admin${c.path}`)
    .set('Cookie', admin.cookie);
  const res = await (c.file
    ? req.attach('file', Buffer.from(c.file.content), c.file.name)
    : req.send(c.body));
  await runtime.indexer.drain();
  return res;
};

const kbDoc = async (status: 'indexed' | 'failed') => {
  const [row] = await db
    .insert(kbDocuments)
    .values({ title: `${TAG} doc`, content: 'Audit text about bookings.', status })
    .returning({ id: kbDocuments.id });
  return row!.id;
};
const kbUpload = (content: string): Call => ({
  method: 'post',
  path: '/chatbot/kb',
  body: {},
  file: { name: `${TAG}.txt`, content },
});

const shopIn = async (status: 'pending' | 'approved' | 'suspended') => {
  const s = await createPublicShop(PREFIX, { name: `Audit ${status}`, city: CITY, status });
  return s.shop.id;
};
const reviewId = async (hidden = false) => {
  const s = await createPublicShop(PREFIX, { name: 'Audit Reviews', city: CITY });
  return insertTestReview(s, author.id, { rating: 3, isHidden: hidden });
};
const photoId = async (hidden = false) => {
  const s = await createPublicShop(PREFIX, { name: 'Audit Photos', city: CITY });
  const [row] = await db
    .insert(shopPhotos)
    .values({ shopId: s.shop.id, url: 'https://example.com/p.jpg', isHidden: hidden })
    .returning({ id: shopPhotos.id });
  return row!.id;
};
const customerId = async (active = true) => {
  const u = await createTestUser(PREFIX, 'customer');
  if (!active)
    await call({
      method: 'patch',
      path: `/users/${u.id}`,
      body: { isActive: false, reason: 'Setup' },
    });
  return u.id;
};

const CASES: Case[] = [
  {
    action: 'shop.approve',
    setup: async () => ({
      method: 'post',
      path: `/shops/${await shopIn('pending')}/approve`,
      body: {},
    }),
    reject: async () => ({
      method: 'post',
      path: `/shops/${await shopIn('approved')}/approve`,
      body: {},
    }),
  },
  {
    action: 'shop.reject',
    setup: async () => ({
      method: 'post',
      path: `/shops/${await shopIn('pending')}/reject`,
      body: { reason: 'Photos are missing' },
    }),
    reject: async () => ({
      method: 'post',
      path: `/shops/${await shopIn('pending')}/reject`,
      body: { reason: 'no' },
    }),
  },
  {
    action: 'shop.suspend',
    setup: async () => ({
      method: 'post',
      path: `/shops/${await shopIn('approved')}/suspend`,
      body: { reason: 'Many complaints' },
    }),
    reject: async () => ({
      method: 'post',
      path: `/shops/${await shopIn('pending')}/suspend`,
      body: { reason: 'Many complaints' },
    }),
  },
  {
    action: 'shop.reactivate',
    setup: async () => ({
      method: 'post',
      path: `/shops/${await shopIn('suspended')}/reactivate`,
      body: {},
    }),
    reject: async () => ({
      method: 'post',
      path: `/shops/${await shopIn('approved')}/reactivate`,
      body: {},
    }),
  },
  {
    action: 'user.deactivate',
    setup: async () => ({
      method: 'patch',
      path: `/users/${await customerId()}`,
      body: { isActive: false, reason: 'Spam' },
    }),
    reject: async () => ({
      method: 'patch',
      path: `/users/${await customerId()}`,
      body: { isActive: false },
    }),
  },
  {
    action: 'user.reactivate',
    setup: async () => ({
      method: 'patch',
      path: `/users/${await customerId(false)}`,
      body: { isActive: true },
    }),
    reject: async () => ({
      method: 'patch',
      path: `/users/${await customerId()}`,
      body: { isActive: true },
    }),
  },
  {
    action: 'review.hide',
    setup: async () => ({
      method: 'patch',
      path: `/reviews/${await reviewId()}`,
      body: { action: 'hide', reason: 'Abuse' },
    }),
    reject: async () => ({
      method: 'patch',
      path: `/reviews/${await reviewId(true)}`,
      body: { action: 'hide', reason: 'Abuse' },
    }),
  },
  {
    action: 'review.unhide',
    setup: async () => ({
      method: 'patch',
      path: `/reviews/${await reviewId(true)}`,
      body: { action: 'unhide' },
    }),
    reject: async () => ({
      method: 'patch',
      path: `/reviews/${await reviewId()}`,
      body: { action: 'unhide' },
    }),
  },
  {
    action: 'review.keep',
    setup: async () => ({
      method: 'patch',
      path: `/reviews/${await reviewId()}`,
      body: { action: 'keep' },
    }),
    reject: async () => ({
      method: 'patch',
      path: `/reviews/${await reviewId(true)}`,
      body: { action: 'keep' },
    }),
  },
  {
    action: 'photo.hide',
    setup: async () => ({
      method: 'patch',
      path: `/photos/${await photoId()}`,
      body: { action: 'hide' },
    }),
    reject: async () => ({
      method: 'patch',
      path: `/photos/${await photoId(true)}`,
      body: { action: 'hide' },
    }),
  },
  {
    action: 'photo.unhide',
    setup: async () => ({
      method: 'patch',
      path: `/photos/${await photoId(true)}`,
      body: { action: 'unhide' },
    }),
    reject: async () => ({
      method: 'patch',
      path: `/photos/${await photoId()}`,
      body: { action: 'unhide' },
    }),
  },
  {
    action: 'category.create',
    setup: () =>
      Promise.resolve({ method: 'post', path: '/categories', body: { name: `${TAG} Cat A` } }),
    reject: () => Promise.resolve({ method: 'post', path: '/categories', body: { name: 'x' } }),
  },
  {
    action: 'category.update',
    setup: async () => {
      const [row] = await db
        .insert(categories)
        .values({ name: `${TAG} Cat B`, slug: `${TAG.toLowerCase()}-cat-b` })
        .returning({ id: categories.id });
      return { method: 'patch', path: `/categories/${row!.id}`, body: { isActive: false } };
    },
    reject: () =>
      Promise.resolve({
        method: 'patch',
        path: `/categories/${randomUUID()}`,
        body: { isActive: false },
      }),
  },
  {
    action: 'city.create',
    setup: () =>
      Promise.resolve({ method: 'post', path: '/cities', body: { name: `${TAG} City A` } }),
    reject: () => Promise.resolve({ method: 'post', path: '/cities', body: {} }),
  },
  {
    action: 'city.update',
    setup: async () => {
      const [row] = await db
        .insert(cities)
        .values({ name: `${TAG} City B`, slug: `${TAG.toLowerCase()}-city-b` })
        .returning({ id: cities.id });
      return { method: 'patch', path: `/cities/${row!.id}`, body: { sortOrder: 3 } };
    },
    reject: () =>
      Promise.resolve({ method: 'patch', path: `/cities/${randomUUID()}`, body: { sortOrder: 3 } }),
  },
  {
    action: 'kb.upload',
    setup: () => Promise.resolve(kbUpload('Q: Audit upload?\nA: Yes.')),
    reject: () => Promise.resolve(kbUpload('   ')),
  },
  {
    action: 'kb.replace',
    // An indexed document exists; the upload replaces it once indexed (logged in the background).
    setup: async () => {
      await kbDoc('indexed');
      return kbUpload('Q: Audit replace?\nA: Yes.');
    },
    reject: () => Promise.resolve(kbUpload('')),
  },
  {
    action: 'kb.update',
    setup: async () => ({
      method: 'patch',
      path: `/chatbot/kb/${await kbDoc('indexed')}`,
      body: { title: `${TAG} renamed` },
    }),
    reject: () =>
      Promise.resolve({
        method: 'patch',
        path: `/chatbot/kb/${randomUUID()}`,
        body: { title: `${TAG} renamed` },
      }),
  },
  {
    action: 'kb.reindex',
    setup: async () => ({
      method: 'post',
      path: `/chatbot/kb/${await kbDoc('failed')}/reindex`,
      body: {},
    }),
    reject: () =>
      Promise.resolve({ method: 'post', path: `/chatbot/kb/${randomUUID()}/reindex`, body: {} }),
  },
  {
    action: 'kb.delete',
    setup: async () => ({
      method: 'delete',
      path: `/chatbot/kb/${await kbDoc('indexed')}`,
      body: {},
    }),
    reject: () =>
      Promise.resolve({ method: 'delete', path: `/chatbot/kb/${randomUUID()}`, body: {} }),
  },
  {
    action: 'chatbot.reindex_shops',
    setup: () => Promise.resolve({ method: 'post', path: '/chatbot/reindex-shops', body: {} }),
    // With no model the chatbot answers 503 and logs nothing.
    reject: () =>
      Promise.resolve({
        method: 'post',
        path: '/chatbot/reindex-shops',
        body: {},
        chat: disabledChatRuntime(db, logger),
      }),
  },
];

const logsFor = (action: AdminAction) =>
  db
    .select({ id: adminLogs.id })
    .from(adminLogs)
    .where(and(eq(adminLogs.adminId, admin.id), eq(adminLogs.action, action)));

describe.skipIf(!runDbTests)('admin audit coverage (real database)', () => {
  beforeAll(async () => {
    admin = await createTestUser(PREFIX, 'admin', 'Audit Admin');
    author = await createTestUser(PREFIX, 'customer', 'Audit Author');
    // The knowledge base holds one document; start empty so no upload is blocked as busy.
    await db.delete(documentChunks).where(eq(documentChunks.sourceType, 'kb'));
    await db.delete(kbDocuments);
  });

  afterAll(async () => {
    await deleteTestUsers(PREFIX);
    await db.delete(categories).where(like(categories.name, `${TAG}%`));
    await db.delete(cities).where(like(cities.name, `${TAG}%`));
    await db.delete(documentChunks).where(eq(documentChunks.sourceType, 'kb'));
    await db.delete(kbDocuments);
    await pool.end();
  });

  it('covers every admin action', () => {
    expect(CASES.map((c) => c.action).sort()).toEqual([...ADMIN_ACTIONS].sort());
  });

  it.each(CASES)('$action: success writes exactly one log row', async ({ action, setup }) => {
    const before = (await logsFor(action)).length;
    const c = await setup();
    const res = await call(c);
    expect(res.status, JSON.stringify(res.body)).toBeLessThan(300);
    const after = await logsFor(action);
    expect(after).toHaveLength(before + 1);
  });

  it.each(CASES)('$action: a rejected call writes none', async ({ action, reject }) => {
    const c = await reject();
    const before = (
      await db.select({ id: adminLogs.id }).from(adminLogs).where(eq(adminLogs.adminId, admin.id))
    ).length;
    const res = await call(c);
    expect(res.status).toBeGreaterThanOrEqual(400);
    const after = (
      await db.select({ id: adminLogs.id }).from(adminLogs).where(eq(adminLogs.adminId, admin.id))
    ).length;
    expect(after, action).toBe(before);
  });
});
