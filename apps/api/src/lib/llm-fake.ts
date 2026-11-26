import { EMBEDDING_DIMENSIONS } from '../db/schema/embedding';
import {
  composeLlm,
  type ChatFilters,
  type ChatProvider,
  type EmbedProvider,
  type LlmClients,
} from './llm';

/**
 * Deterministic models for tests and for `LLM_PROVIDER=fake` in development (task 10.1). No network.
 * Embeddings are a hashed bag of words, so texts that share words are close and retrieval tests mean something.
 */

const STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'is',
  'are',
  'do',
  'does',
  'i',
  'my',
  'to',
  'of',
  'in',
  'on',
  'for',
  'and',
  'or',
  'can',
  'how',
  'what',
  'which',
  'with',
  'it',
  'you',
  'me',
]);

/** FNV-1a 32-bit hash. */
function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function fakeTokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

/** A 768-number unit vector: each word adds 1 to its hashed bucket. */
export function fakeEmbedding(text: string): number[] {
  const v = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  for (const token of fakeTokens(text)) v[fnv1a(token) % EMBEDDING_DIMENSIONS]! += 1;
  const norm = Math.sqrt(v.reduce((sum, x) => sum + x * x, 0));
  if (norm === 0) {
    v[0] = 1;
    return v;
  }
  return v.map((x) => x / norm);
}

/** A follow-up that leans on the previous turn ("is it open on Sunday?"). */
const PRONOUN = /\b(it|they|them|there|that|those|its|their)\b/i;

/** Filters a test can rely on: "in <City>" and "under Rs <n>". */
export function fakeFilters(question: string): ChatFilters {
  const filters: ChatFilters = {};
  const city = /\bin ([A-Z][a-z]+)\b/.exec(question);
  if (city) filters.city = city[1]!;
  const price = /\bunder (?:rs\.?|pkr)\s*([\d,]+)/i.exec(question);
  if (price) filters.maxPrice = Number(price[1]!.replace(/,/g, ''));
  return filters;
}

export const FAKE_MODEL = 'fake';
export const FAKE_ANSWER = 'Based on the sources [1].';

export function fakeChatProvider(answer: string = FAKE_ANSWER): ChatProvider {
  return {
    name: 'fake',
    model: FAKE_MODEL,
    // The rewrite prompt carries <question> and <history>; answer in the JSON the real models are asked for.
    complete(input) {
      const question = /<question>\n([\s\S]*?)\n<\/question>/.exec(input.prompt)?.[1] ?? '';
      const lastUser = [...input.prompt.matchAll(/^User: (.*)$/gm)].at(-1)?.[1];
      const standaloneQuestion =
        lastUser && PRONOUN.test(question) ? `${lastUser} ${question}` : question;
      return Promise.resolve(
        JSON.stringify({ standaloneQuestion, filters: fakeFilters(standaloneQuestion) }),
      );
    },
    async *stream() {
      for (const word of answer.split(/(?<= )/)) {
        await Promise.resolve();
        yield word;
      }
    },
  };
}

export const fakeEmbedProvider: EmbedProvider = {
  name: 'fake-embeddings',
  embedDocuments: (texts) => Promise.resolve(texts.map(fakeEmbedding)),
  embedQuery: (text) => Promise.resolve(fakeEmbedding(text)),
};

export type FakeLlmOptions = {
  /** Text `streamAnswer` yields, word by word. */
  answer?: string;
  /** Replace any client method (e.g. make `streamAnswer` throw). */
  overrides?: Partial<LlmClients>;
};

export function createFakeLlm(options: FakeLlmOptions = {}): LlmClients {
  const base = composeLlm({
    enabled: true,
    chat: [fakeChatProvider(options.answer ?? FAKE_ANSWER)],
    embed: fakeEmbedProvider,
  });
  return { ...base, ...options.overrides };
}
