import { describe, expect, it } from 'vitest';
import { authorName } from './author-name';

describe('authorName', () => {
  it('two words give first name and initial', () => {
    expect(authorName('Ali Hassan')).toBe('Ali H.');
  });
  it('uses the last word for three words', () => {
    expect(authorName('Syed Ali Hassan')).toBe('Syed H.');
  });
  it('one word stays', () => {
    expect(authorName('Ayesha')).toBe('Ayesha');
  });
  it('extra spaces are trimmed', () => {
    expect(authorName('  Sara   iqbal ')).toBe('Sara I.');
  });
  it('urdu script name keeps first word and initial', () => {
    expect(authorName('علی حسن')).toBe('علی ح.');
  });
  it('empty name falls back', () => {
    expect(authorName('   ')).toBe('Customer');
  });
});
