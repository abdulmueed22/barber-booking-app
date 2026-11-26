import { describe, expect, it, vi } from 'vitest';
import { parseEnv, type Env } from '../config/env';
import { logger } from './logger';
import {
  classifyError,
  composeLlm,
  createBreaker,
  createLlm,
  EmbeddingDimensionError,
  LlmUnavailableError,
  parseRewrite,
  type ChatProvider,
  type EmbedProvider,
} from './llm';
import { createFakeLlm, fakeEmbedding, fakeFilters } from './llm-fake';

const BASE = {
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
};
const envOf = (extra: Record<string, string>): Env => parseEnv({ ...BASE, ...extra });

const cosine = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i]!, 0);

function httpError(status: number, message = `HTTP ${status}`) {
  return Object.assign(new Error(message), { status });
}

function stubChat(name: string, behaviour: { fail?: Error; tokens?: string[] }): ChatProvider {
  return {
    name,
    model: `${name}-model`,
    complete: vi.fn(() =>
      behaviour.fail
        ? Promise.reject(behaviour.fail)
        : Promise.resolve('{"standaloneQuestion":"q","filters":{}}'),
    ),
    stream: vi.fn(async function* () {
      await Promise.resolve();
      if (behaviour.fail) throw behaviour.fail;
      for (const t of behaviour.tokens ?? ['ok']) yield t;
    }),
  };
}

const embedOk: EmbedProvider = {
  name: 'emb',
  embedDocuments: (texts) => Promise.resolve(texts.map(() => new Array<number>(768).fill(0.1))),
  embedQuery: () => Promise.resolve(new Array<number>(768).fill(0.1)),
};

async function collect(tokens: AsyncIterable<string>) {
  let out = '';
  for await (const t of tokens) out += t;
  return out;
}

describe('createLlm picks the provider from env', () => {
  it('builds gemini with groq as fallback', () => {
    const llm = createLlm(
      envOf({
        LLM_PROVIDER: 'gemini',
        LLM_MODEL: 'gemini-x',
        GOOGLE_API_KEY: 'g',
        GROQ_API_KEY: 'q',
        GROQ_MODEL: 'groq-x',
      }),
      logger,
    );
    expect(llm.enabled).toBe(true);
    expect(llm.modelName).toBe('gemini-x');
  });

  it('builds groq as primary and still embeds with Gemini', () => {
    const llm = createLlm(
      envOf({ LLM_PROVIDER: 'groq', GOOGLE_API_KEY: 'g', GROQ_API_KEY: 'q', GROQ_MODEL: 'groq-x' }),
      logger,
    );
    expect(llm.enabled).toBe(true);
    expect(llm.modelName).toBe('groq-x');
  });

  it('builds the fake', () => {
    const llm = createLlm(envOf({ LLM_PROVIDER: 'fake' }), logger);
    expect(llm.enabled).toBe(true);
    expect(llm.modelName).toBe('fake');
  });

  it('is disabled when the key or the model is missing', () => {
    expect(createLlm(envOf({ LLM_PROVIDER: 'gemini', LLM_MODEL: 'x' }), logger).enabled).toBe(
      false,
    );
    expect(createLlm(envOf({ LLM_PROVIDER: 'gemini', GOOGLE_API_KEY: 'g' }), logger).enabled).toBe(
      false,
    );
    // Groq chat without a Gemini key has no embeddings.
    expect(
      createLlm(envOf({ LLM_PROVIDER: 'groq', GROQ_API_KEY: 'q', GROQ_MODEL: 'm' }), logger)
        .enabled,
    ).toBe(false);
  });

  it('disabled clients report unavailable and throw LlmUnavailableError', async () => {
    const llm = createLlm(envOf({ LLM_PROVIDER: 'gemini' }), logger);
    expect(llm.status()).toEqual({ available: false, reason: 'config' });
    await expect(llm.embedQuery('x')).rejects.toBeInstanceOf(LlmUnavailableError);
  });
});

describe('env rules', () => {
  it('rejects EMBEDDING_DIM other than 768', () => {
    expect(() => envOf({ EMBEDDING_DIM: '1536' })).toThrow(/EMBEDDING_DIM/);
  });
  it('refuses the fake provider in production', () => {
    expect(() => envOf({ NODE_ENV: 'production', LLM_PROVIDER: 'fake' })).toThrow(/LLM_PROVIDER/);
  });
  it('needs GROQ_API_KEY when groq is the provider', () => {
    expect(() => envOf({ LLM_PROVIDER: 'groq' })).toThrow(/GROQ_API_KEY/);
  });
});

describe('fake models', () => {
  it('same text has similarity 1; shared words beat unrelated text', () => {
    const a = fakeEmbedding('beard trim price in Lahore');
    expect(cosine(a, fakeEmbedding('beard trim price in Lahore'))).toBeCloseTo(1, 6);
    const shared = cosine(a, fakeEmbedding('Lahore beard trim'));
    const unrelated = cosine(a, fakeEmbedding('cancel booking policy'));
    expect(shared).toBeGreaterThan(unrelated);
  });

  it('vectors have 768 numbers and unit length', () => {
    const v = fakeEmbedding('haircut');
    expect(v).toHaveLength(768);
    expect(Math.sqrt(cosine(v, v))).toBeCloseTo(1, 6);
  });

  it('parses simple filters', () => {
    expect(fakeFilters('beard trims in Lahore under Rs 1,000')).toEqual({
      city: 'Lahore',
      maxPrice: 1000,
    });
  });

  it('rewrite joins a pronoun follow-up to the last user turn', async () => {
    const llm = createFakeLlm();
    const res = await llm.rewrite({
      question: 'is it open on Sunday?',
      history: [
        { role: 'user', content: 'Tell me about Fade Studio' },
        { role: 'assistant', content: 'Fade Studio is in Gulberg [1].' },
      ],
    });
    expect(res.standaloneQuestion).toBe('Tell me about Fade Studio is it open on Sunday?');
  });

  it('streams the answer word by word', async () => {
    const llm = createFakeLlm({ answer: 'one two three' });
    const { model, tokens } = await llm.streamAnswer({ system: 's', prompt: 'p' });
    expect(model).toBe('fake');
    expect(await collect(tokens)).toBe('one two three');
  });
});

describe('parseRewrite', () => {
  it('reads JSON inside prose or a code fence', () => {
    expect(
      parseRewrite(
        '```json\n{"standaloneQuestion":"Shops in Lahore","filters":{"city":"Lahore","maxPrice":"900"}}\n```',
        'x',
      ),
    ).toEqual({
      standaloneQuestion: 'Shops in Lahore',
      filters: { city: 'Lahore', maxPrice: 900 },
    });
  });
  it('drops null filters and falls back on bad JSON', () => {
    expect(parseRewrite('{"standaloneQuestion":"q","filters":{"city":null}}', 'x')).toEqual({
      standaloneQuestion: 'q',
      filters: {},
    });
    expect(parseRewrite('not json', 'original')).toEqual({
      standaloneQuestion: 'original',
      filters: {},
    });
  });
});

describe('classifyError', () => {
  it.each([
    [httpError(429), 'quota'],
    [new Error('[429 Too Many Requests] RESOURCE_EXHAUSTED: quota exceeded'), 'quota'],
    [httpError(503, 'This model is currently experiencing high demand'), 'overloaded'],
    [httpError(500), 'overloaded'],
    [httpError(401), 'config'],
    [httpError(404, 'models/gemini-2.5-flash is no longer available to new users'), 'config'],
    [Object.assign(new Error('timeout'), { name: 'TimeoutError' }), 'timeout'],
    [new TypeError('fetch failed'), 'network'],
    [httpError(400, 'Invalid argument'), 'unknown'],
  ])('%s → %s', (error, reason) => {
    expect(classifyError(error)).toBe(reason);
  });
});

describe('fallback and breaker', () => {
  it('Gemini 429 before the first token → Groq answers and reports its model', async () => {
    const gemini = stubChat('gemini', { fail: httpError(429) });
    const groq = stubChat('groq', { tokens: ['from ', 'groq'] });
    const llm = composeLlm({ enabled: true, chat: [gemini, groq], embed: embedOk });
    const { model, tokens } = await llm.streamAnswer({ system: 's', prompt: 'p' });
    expect(model).toBe('groq-model');
    expect(await collect(tokens)).toBe('from groq');
  });

  it('a 400 from Gemini does not fall back', async () => {
    const groq = stubChat('groq', {});
    const llm = composeLlm({
      enabled: true,
      chat: [stubChat('gemini', { fail: httpError(400, 'bad') }), groq],
      embed: embedOk,
    });
    await expect(llm.rewrite({ question: 'q', history: [] })).rejects.toMatchObject({
      name: 'LlmUnavailableError',
      reason: 'unknown',
    });
    expect(groq.complete).not.toHaveBeenCalled();
  });

  it('without a Groq key a quota error surfaces as LlmUnavailableError(quota)', async () => {
    const llm = composeLlm({
      enabled: true,
      chat: [stubChat('gemini', { fail: httpError(429) })],
      embed: embedOk,
    });
    await expect(llm.streamAnswer({ system: 's', prompt: 'p' })).rejects.toMatchObject({
      reason: 'quota',
      provider: 'gemini',
    });
  });

  it('a quota error opens the breaker for 5 minutes, then it closes', async () => {
    let now = 0;
    const breaker = createBreaker(() => now);
    const gemini = stubChat('gemini', { fail: httpError(429) });
    const llm = composeLlm({ enabled: true, chat: [gemini], embed: embedOk, breaker });
    await expect(llm.rewrite({ question: 'q', history: [] })).rejects.toThrow();
    expect(llm.status()).toEqual({ available: false, reason: 'quota' });
    // While open the provider is not called again.
    await expect(llm.rewrite({ question: 'q', history: [] })).rejects.toThrow();
    expect(gemini.complete).toHaveBeenCalledTimes(1);
    now = 4 * 60_000;
    expect(llm.status().available).toBe(false);
    now = 5 * 60_000;
    expect(llm.status()).toEqual({ available: true });
  });

  it('a success closes the breaker of that provider', () => {
    const breaker = createBreaker(() => 0);
    breaker.trip('gemini', 'overloaded');
    expect(breaker.isOpen('gemini')).toBe('overloaded');
    breaker.reset('gemini');
    expect(breaker.isOpen('gemini')).toBeUndefined();
  });

  it('error messages never contain the key or the prompt', async () => {
    const llm = composeLlm({
      enabled: true,
      chat: [stubChat('gemini', { fail: httpError(429, 'key=AIzaSECRET prompt=hello') })],
      embed: embedOk,
    });
    const error = await llm.streamAnswer({ system: 's', prompt: 'hello' }).catch((e: Error) => e);
    expect(String((error as Error).message)).not.toMatch(/AIzaSECRET|hello/);
  });
});

describe('embeddings', () => {
  it('embedDocuments batches 250 texts as 100 + 100 + 50', async () => {
    const sizes: number[] = [];
    const embed: EmbedProvider = {
      ...embedOk,
      embedDocuments: (texts) => {
        sizes.push(texts.length);
        return embedOk.embedDocuments(texts);
      },
    };
    const llm = composeLlm({ enabled: true, chat: [], embed });
    const out = await llm.embedDocuments(Array.from({ length: 250 }, (_, i) => `t${i}`));
    expect(out).toHaveLength(250);
    expect(sizes).toEqual([100, 100, 50]);
  });

  it('retries a 429 and then succeeds', async () => {
    let calls = 0;
    const embed: EmbedProvider = {
      ...embedOk,
      embedDocuments: (texts) => {
        calls += 1;
        return calls === 1 ? Promise.reject(httpError(429)) : embedOk.embedDocuments(texts);
      },
    };
    const sleep = vi.fn(() => Promise.resolve());
    const llm = composeLlm({ enabled: true, chat: [], embed, sleep });
    await expect(llm.embedDocuments(['a'])).resolves.toHaveLength(1);
    expect(sleep).toHaveBeenCalledWith(1000);
  });

  it('a wrong-size embedding throws EmbeddingDimensionError', async () => {
    const embed: EmbedProvider = { ...embedOk, embedQuery: () => Promise.resolve([1, 2, 3]) };
    const llm = composeLlm({ enabled: true, chat: [], embed });
    await expect(llm.embedQuery('x')).rejects.toBeInstanceOf(EmbeddingDimensionError);
  });
});
