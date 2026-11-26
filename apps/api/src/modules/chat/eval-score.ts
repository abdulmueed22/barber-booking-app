import type { ChatSource } from '@barber/shared';

/**
 * Scoring of the chatbot eval (task 10.9, SRS §4.4). Pure, so it is unit-tested; `apps/api/eval/run-eval.ts`
 * runs the real pipeline and feeds the outcomes here.
 */

export type EvalItem = {
  id: string;
  question: string;
  /** kb: answered from the knowledge base; shop: from shop data; none: must get the fallback. */
  kind: 'kb' | 'shop' | 'none';
  /** At least one of these source titles must be cited. */
  expectSources?: string[];
  /** Each must appear in the answer (case-insensitive). */
  mustInclude?: string[];
};

export type EvalOutcome = { answer: string; sources: ChatSource[]; unanswered: boolean };

export type EvalScore = { pass: boolean; invented: boolean; reason: string };

export const TARGET_ACCURACY = 0.85;

export function scoreItem(item: EvalItem, outcome: EvalOutcome | null): EvalScore {
  if (!outcome) return { pass: false, invented: false, reason: 'no answer (error)' };
  if (item.kind === 'none') {
    // Anything other than the fallback on a question the knowledge base cannot answer is an invented answer.
    return outcome.unanswered
      ? { pass: true, invented: false, reason: 'fallback' }
      : { pass: false, invented: true, reason: 'answered a not-in-KB question' };
  }
  if (outcome.unanswered) return { pass: false, invented: false, reason: 'fallback' };
  const titles = outcome.sources.map((s) => s.title.toLowerCase());
  const expected = item.expectSources ?? [];
  if (expected.length && !expected.some((t) => titles.includes(t.toLowerCase()))) {
    return { pass: false, invented: false, reason: `missing source (${expected.join(' | ')})` };
  }
  const answer = outcome.answer.toLowerCase();
  const missing = (item.mustInclude ?? []).filter((w) => !answer.includes(w.toLowerCase()));
  if (missing.length) {
    return { pass: false, invented: false, reason: `missing "${missing.join('", "')}"` };
  }
  return { pass: true, invented: false, reason: 'ok' };
}

export function summarize(scores: EvalScore[]): {
  total: number;
  passed: number;
  accuracy: number;
  invented: number;
  ok: boolean;
} {
  const total = scores.length;
  const passed = scores.filter((s) => s.pass).length;
  const invented = scores.filter((s) => s.invented).length;
  const accuracy = total ? passed / total : 0;
  return { total, passed, accuracy, invented, ok: accuracy >= TARGET_ACCURACY && invented === 0 };
}
