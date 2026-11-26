import { describe, expect, it } from 'vitest';
import { scoreItem, summarize, type EvalItem } from './eval-score';

const kb: EvalItem = {
  id: 'kb-1',
  question: 'How do I cancel?',
  kind: 'kb',
  expectSources: ['Barber Booking - Questions and Answers'],
  mustInclude: ['2 hours'],
};
const none: EvalItem = { id: 'none-1', question: 'Weather?', kind: 'none' };
const faq = [
  { n: 1, title: 'Barber Booking - Questions and Answers', url: '/help', type: 'kb' as const },
];

describe('scoreItem', () => {
  it('passes a kb/shop answer with the expected source and words', () => {
    expect(
      scoreItem(kb, { answer: 'Cancel until 2 hours before [1].', sources: faq, unanswered: false })
        .pass,
    ).toBe(true);
  });

  it('fails on a missing source, a missing word, a fallback or an error', () => {
    expect(scoreItem(kb, { answer: '2 hours', sources: [], unanswered: false }).reason).toMatch(
      /source/,
    );
    expect(
      scoreItem(kb, { answer: 'Cancel anytime', sources: faq, unanswered: false }).reason,
    ).toMatch(/2 hours/);
    expect(scoreItem(kb, { answer: 'x', sources: faq, unanswered: true }).pass).toBe(false);
    expect(scoreItem(kb, null).pass).toBe(false);
  });

  it('a not-in-KB question passes only with the fallback; any answer is invented', () => {
    expect(scoreItem(none, { answer: '', sources: [], unanswered: true })).toMatchObject({
      pass: true,
      invented: false,
    });
    expect(scoreItem(none, { answer: 'Sunny', sources: faq, unanswered: false })).toMatchObject({
      pass: false,
      invented: true,
    });
  });
});

describe('summarize', () => {
  it('needs 85% and no invented answers', () => {
    const ok = { pass: true, invented: false, reason: 'ok' };
    const miss = { pass: false, invented: false, reason: 'x' };
    const invented = { pass: false, invented: true, reason: 'x' };
    expect(
      summarize([...Array<typeof ok>(17).fill(ok), ...Array<typeof miss>(3).fill(miss)]),
    ).toMatchObject({
      accuracy: 0.85,
      ok: true,
    });
    expect(summarize([...Array<typeof ok>(19).fill(ok), invented]).ok).toBe(false);
    expect(summarize([ok, miss]).ok).toBe(false);
  });
});
