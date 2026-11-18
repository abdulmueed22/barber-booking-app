import { describe, expect, it } from 'vitest';
import { effectiveSort, shopSearchQuerySchema } from './public';

const parse = (query: Record<string, string>) => shopSearchQuerySchema.safeParse(query);
const paths = (query: Record<string, string>) => {
  const result = parse(query);
  return result.success ? [] : result.error.issues.map((i) => i.path.join('.'));
};

describe('shopSearchQuerySchema', () => {
  it('parses a full query with coercion and defaults', () => {
    const result = parse({
      q: ' fade ',
      city: 'Lahore',
      minPrice: '500',
      openNow: 'true',
      minRating: '4.5',
    });
    expect(result.success).toBe(true);
    expect(result.data).toMatchObject({
      q: 'fade',
      city: 'Lahore',
      minPrice: 500,
      openNow: true,
      minRating: 4.5,
      page: 1,
      limit: 12,
    });
  });

  it('lat without lng is rejected', () => {
    expect(paths({ lat: '31.5' })).toContain('lng');
  });

  it('distance sort needs coordinates', () => {
    expect(paths({ sort: 'distance' })).toContain('sort');
    expect(parse({ sort: 'distance', lat: '31.5', lng: '74.3' }).success).toBe(true);
  });

  it('radius needs coordinates', () => {
    expect(paths({ radiusKm: '5' })).toContain('radiusKm');
  });

  it('relevance needs q', () => {
    expect(paths({ sort: 'relevance' })).toContain('sort');
  });

  it('minPrice above maxPrice is rejected', () => {
    expect(paths({ minPrice: '2000', maxPrice: '500' })).toContain('minPrice');
  });

  it('unknown minRating is rejected', () => {
    expect(paths({ minRating: '2' })).toContain('minRating');
  });

  it('unknown radius is rejected', () => {
    expect(paths({ radiusKm: '3', lat: '31.5', lng: '74.3' })).toContain('radiusKm');
  });

  it('limit above 50 is rejected', () => {
    expect(paths({ limit: '51' })).toContain('limit');
  });

  it('unknown key is rejected', () => {
    expect(parse({ owner: 'x' }).success).toBe(false);
  });

  it('effective sort prefers distance, then relevance, then rating', () => {
    expect(effectiveSort({ lat: 1, lng: 2, q: 'x' })).toBe('distance');
    expect(effectiveSort({ q: 'x' })).toBe('relevance');
    expect(effectiveSort({})).toBe('rating');
    expect(effectiveSort({ sort: 'price_asc', q: 'x' })).toBe('price_asc');
  });
});
