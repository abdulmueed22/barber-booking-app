import { describe, expect, it } from 'vitest';
import {
  filtersToQuery,
  filtersToUrl,
  isDefaultFilters,
  parseFilters,
  withFilter,
} from './barber-bookings-filters';

const TODAY = '2030-01-07';
const parse = (qs: string) => parseFilters(new URLSearchParams(qs));

describe('barber bookings filters', () => {
  it('upcoming starts today ascending', () => {
    expect(filtersToQuery(parse(''), TODAY)).toBe('from=2030-01-07&sort=starts_at&page=1&limit=20');
  });

  it('today is one day', () => {
    expect(filtersToQuery(parse('preset=today'), TODAY)).toBe(
      'from=2030-01-07&to=2030-01-07&sort=starts_at&page=1&limit=20',
    );
  });

  it('past ends yesterday descending', () => {
    expect(filtersToQuery(parse('preset=past'), TODAY)).toBe(
      'to=2030-01-06&sort=-starts_at&page=1&limit=20',
    );
  });

  it('custom keeps from and to, swapping them when reversed', () => {
    expect(filtersToQuery(parse('preset=custom&from=2030-01-01&to=2030-01-31'), TODAY)).toContain(
      'from=2030-01-01&to=2030-01-31',
    );
    expect(filtersToQuery(parse('preset=custom&from=2030-01-31&to=2030-01-01'), TODAY)).toContain(
      'from=2030-01-01&to=2030-01-31',
    );
  });

  it('ignores from and to outside the custom preset', () => {
    expect(parse('preset=past&from=2030-01-01')).toMatchObject({ from: '', to: '' });
  });

  it('drops an invalid status and duplicates', () => {
    expect(parse('status=pending,done,pending,no_show').status).toEqual(['pending', 'no_show']);
  });

  it('sends status, staff and a search of 2 or more characters', () => {
    const query = filtersToQuery(parse('status=pending,confirmed&staff=s1&q=al'), TODAY);
    expect(query).toContain('status=pending%2Cconfirmed');
    expect(query).toContain('staffId=s1');
    expect(query).toContain('q=al');
    expect(filtersToQuery(parse('q=a'), TODAY)).not.toContain('q=');
  });

  it('filter change resets page', () => {
    const f = parse('page=3');
    expect(f.page).toBe(3);
    expect(withFilter(f, { staff: 's1' }).page).toBe(1);
  });

  it('writes a short page URL and knows the default', () => {
    expect(filtersToUrl(parse(''))).toBe('');
    expect(isDefaultFilters(parse(''))).toBe(true);
    const f = parse('preset=custom&from=2030-01-01&status=cancelled&page=2');
    expect(filtersToUrl(f)).toBe('preset=custom&from=2030-01-01&status=cancelled&page=2');
    expect(isDefaultFilters(f)).toBe(false);
  });

  it('treats a bad page as page 1', () => {
    expect(parse('page=-2').page).toBe(1);
    expect(parse('page=abc').page).toBe(1);
  });
});
