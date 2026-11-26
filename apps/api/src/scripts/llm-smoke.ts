/** Manual check of the real model wiring: `npx tsx src/scripts/llm-smoke.ts`. Never run in tests or CI. */
/* eslint-disable no-console -- a manual CLI check prints to the terminal */
import { env } from '../config/env';
import { createLlm } from '../lib/llm';
import { logger } from '../lib/logger';

const llm = createLlm(env, logger);
console.log('enabled', llm.enabled, 'primary', llm.modelName, 'status', llm.status());
const v = await llm.embedQuery('beard trim in Lahore');
console.log('embedding length', v.length);
const r = await llm.rewrite({
  question: 'is it open on sunday?',
  history: [{ role: 'user', content: 'Tell me about Fade Studio in Gulberg Lahore' }],
});
console.log('rewrite', JSON.stringify(r));
const t0 = Date.now();
const { model, tokens } = await llm.streamAnswer({
  system: 'Answer in one short sentence.',
  prompt: 'Say hello to a barber shop customer.',
});
let first = 0;
let text = '';
for await (const tok of tokens) {
  first ||= Date.now() - t0;
  text += tok;
}
console.log('answer by', model, `first token ${first} ms:`, text.trim());
