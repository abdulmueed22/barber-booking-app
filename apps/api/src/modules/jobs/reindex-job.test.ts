import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { db } from '../../db/client';
import { composeLlm } from '../../lib/llm';
import { createFakeLlm } from '../../lib/llm-fake';
import { logger } from '../../lib/logger';
import { codeOf } from '../../test/http';
import { testApp } from '../../test/shops';
import { createIngestService } from '../chat/ingest-service';
import type { ChatRuntime } from '../chat/runtime';
import { noopShopIndexer } from '../chat/shop-indexer';

const SECRET = 'reindex-test-secret-123';

function runtime(enabled: boolean) {
  const reindexDue = vi.fn(() => Promise.resolve({ indexed: 2, removed: 1, failed: 0 }));
  const llm = enabled ? createFakeLlm() : composeLlm({ enabled: false, chat: [], embed: null });
  const chat: ChatRuntime = {
    llm,
    ingest: createIngestService({ db, llm, logger }),
    indexer: { ...noopShopIndexer, reindexDue },
    minSimilarity: 0.75,
  };
  return { chat, reindexDue };
}

describe('POST /api/v1/jobs/reindex-shops', () => {
  it('runs the reindex with the secret', async () => {
    const { chat, reindexDue } = runtime(true);
    const res = await request(testApp({ chat, cronSecret: SECRET }))
      .post('/api/v1/jobs/reindex-shops')
      .set('x-cron-secret', SECRET);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ indexed: 2, removed: 1, failed: 0 });
    expect(reindexDue).toHaveBeenCalledOnce();
    expect(res.headers['cache-control']).toContain('no-store');
  });

  it('401 with a wrong secret', async () => {
    const { chat, reindexDue } = runtime(true);
    const res = await request(testApp({ chat, cronSecret: SECRET }))
      .post('/api/v1/jobs/reindex-shops')
      .set('x-cron-secret', 'wrong-secret-value-000');
    expect(res.status).toBe(401);
    expect(codeOf(res)).toBe('CRON_UNAUTHORIZED');
    expect(reindexDue).not.toHaveBeenCalled();
  });

  it('503 JOBS_DISABLED when no secret is configured', async () => {
    const { chat } = runtime(true);
    const res = await request(testApp({ chat, cronSecret: null }))
      .post('/api/v1/jobs/reindex-shops')
      .set('x-cron-secret', SECRET);
    expect(res.status).toBe(503);
    expect(codeOf(res)).toBe('JOBS_DISABLED');
  });

  it('503 CHAT_DISABLED when the chatbot has no model', async () => {
    const { chat, reindexDue } = runtime(false);
    const res = await request(testApp({ chat, cronSecret: SECRET }))
      .post('/api/v1/jobs/reindex-shops')
      .set('x-cron-secret', SECRET);
    expect(res.status).toBe(503);
    expect(codeOf(res)).toBe('CHAT_DISABLED');
    expect(reindexDue).not.toHaveBeenCalled();
  });
});
