/**
 * `npm run eval -w @barber/api` (task 10.9, SRS §4.4): asks the 30 questions in questions.json through the real chat
 * pipeline (real model, configured database), one at a time with no history, and prints the accuracy. Exits 1 below
 * 85 % or on any invented answer. Needs a seeded and indexed database (`npm run db:seed`, then
 * `npm run chat:index -w @barber/api`). Writes nothing to chat_messages. Not part of `npm test` or CI: it needs a
 * real key and uses free-tier quota.
 */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../src/config/env';
import { db, pool } from '../src/db/client';
import { createLlm } from '../src/lib/llm';
import { logger } from '../src/lib/logger';
import { createChatService } from '../src/modules/chat/chat-service';
import {
  scoreItem,
  summarize,
  type EvalItem,
  type EvalScore,
} from '../src/modules/chat/eval-score';

if (env.NODE_ENV === 'production' || env.LLM_PROVIDER === 'fake') {
  console.error(
    'The eval needs a real model and a non-production database (LLM_PROVIDER gemini or groq).',
  );
  process.exit(1);
}

const dir = path.dirname(fileURLToPath(import.meta.url));
const items = JSON.parse(await readFile(path.join(dir, 'questions.json'), 'utf8')) as EvalItem[];
/** Free tiers allow a few requests a minute; each question makes two chat calls and one embedding. */
const DELAY_MS = Number(process.env.EVAL_DELAY_MS ?? 15_000);
const RETRY_AFTER_MS = 65_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A fresh client and breaker, so one rate-limit window does not fail every later question. */
function makeService() {
  const llm = createLlm(env, logger);
  return {
    llm,
    service: createChatService({
      db,
      llm,
      minSimilarity: env.CHAT_MIN_SIMILARITY,
      logger,
      persist: false,
    }),
  };
}

let { llm, service } = makeService();
if (!llm.enabled) {
  console.error('The chatbot is not configured: set GOOGLE_API_KEY and LLM_MODEL.');
  process.exit(1);
}

const ask = (question: string) =>
  service.ask(
    { question, userId: null },
    { send: () => undefined, signal: new AbortController().signal },
  );

const rows: { id: string; result: string; score: string; ms: number; reason: string }[] = [];
const scores: EvalScore[] = [];
for (const [i, item] of items.entries()) {
  if (i > 0) await sleep(DELAY_MS);
  let result = await ask(item.question);
  if (!result) {
    // Rate limited: wait for the window to pass and try once more with a fresh breaker.
    console.log(`${item.id}: no answer, retrying in ${RETRY_AFTER_MS / 1000} s`);
    await sleep(RETRY_AFTER_MS);
    ({ llm, service } = makeService());
    result = await ask(item.question);
  }
  const score = scoreItem(item, result);
  scores.push(score);
  console.log(`${item.id}: ${score.pass ? 'PASS' : 'FAIL'} (${score.reason})`);
  rows.push({
    id: item.id,
    result: score.pass ? 'PASS' : score.invented ? 'INVENTED' : 'FAIL',
    score: result?.topScore?.toFixed(2) ?? '-',
    ms: result?.latencyMs ?? 0,
    reason: score.reason,
  });
}
console.table(rows);
const s = summarize(scores);
console.log(
  `Accuracy ${(s.accuracy * 100).toFixed(0)}% (${s.passed}/${s.total}), invented ${s.invented}, ` +
    `threshold ${env.CHAT_MIN_SIMILARITY}, model ${llm.modelName}: ${s.ok ? 'PASS' : 'FAIL'}`,
);
await pool.end();
process.exit(s.ok ? 0 : 1);
