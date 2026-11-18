import { describe, expect, it } from 'vitest';
import { nextFreeSlug, slugify } from './slug';

describe('slugify', () => {
  it('slugifies name with spaces and symbols', () => {
    expect(slugify("  Ali's  Barber & Co.  ")).toBe('ali-s-barber-co');
  });

  it('strips diacritics', () => {
    expect(slugify('Café Crème Salon')).toBe('cafe-creme-salon');
  });

  it('falls back to shop', () => {
    expect(slugify('حجام')).toBe('shop');
    expect(slugify('---')).toBe('shop');
  });

  it('cuts to 120 chars without trailing dash', () => {
    const slug = slugify(`${'a'.repeat(119)} b`);
    expect(slug.length).toBeLessThanOrEqual(120);
    expect(slug.endsWith('-')).toBe(false);
  });
});

describe('nextFreeSlug', () => {
  it('returns the base when it is free', () => {
    expect(nextFreeSlug('fade', ['fade-house'])).toBe('fade');
  });

  it('nextFreeSlug picks -3 when base and -2 exist', () => {
    expect(nextFreeSlug('fade', ['fade', 'fade-2', 'fade-house'])).toBe('fade-3');
  });

  it('picks -2 when only the base exists', () => {
    expect(nextFreeSlug('fade', ['fade'])).toBe('fade-2');
  });
});
