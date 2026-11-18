import { describe, expect, it } from 'vitest';
import {
  activeFilterCount,
  hrefFor,
  paramsToSearchQuery,
  searchQueryToParams,
  toApiQuery,
  withFilter,
  withPage,
} from './shop-search';

const parse = (query: string) => paramsToSearchQuery(new URLSearchParams(query));

describe('shop search URL state', () => {
  it('round trips every key', () => {
    const query =
      'q=fade&city=Lahore&category=haircut&minPrice=500&maxPrice=1500&minRating=4&openNow=true&lat=31.52&lng=74.35&radiusKm=5&sort=distance&view=map&page=3';
    const state = parse(query);
    expect(state).toEqual({
      q: 'fade',
      city: 'Lahore',
      category: 'haircut',
      minPrice: 500,
      maxPrice: 1500,
      minRating: 4,
      openNow: true,
      lat: 31.52,
      lng: 74.35,
      radiusKm: 5,
      sort: 'distance',
      view: 'map',
      page: 3,
    });
    expect(searchQueryToParams(state).toString()).toBe(query);
  });

  it('drops defaults page 1 and limit 12', () => {
    expect(hrefFor(parse('page=1&city=Lahore'))).toBe('/shops?city=Lahore');
    expect(hrefFor(parse(''))).toBe('/shops');
    expect(toApiQuery(parse('city=Lahore'))).toBe('city=Lahore');
    expect(toApiQuery(parse('city=Lahore&view=map'))).toBe('city=Lahore&limit=50');
  });

  it('treats empty params from the hero form as absent', () => {
    expect(parse('city=&category=')).toEqual({ page: 1 });
  });

  it('drops invalid values one by one', () => {
    expect(parse('q=a&city=Lahore&minRating=2&page=0&openNow=yes&category=Bad Slug')).toEqual({
      city: 'Lahore',
      page: 1,
    });
    expect(parse('openNow=false')).toEqual({ page: 1 });
  });

  it('drops distance sort without coordinates', () => {
    expect(parse('sort=distance&city=Lahore')).toEqual({ city: 'Lahore', page: 1 });
    expect(parse('lat=31.5&radiusKm=5&sort=distance')).toEqual({ page: 1 });
  });

  it('drops a reversed price range', () => {
    expect(parse('minPrice=2000&maxPrice=500')).toEqual({ page: 1 });
  });

  it('changing a filter resets page', () => {
    const next = withFilter(parse('city=Lahore&page=4'), { category: 'beard' });
    expect(next).toEqual({ city: 'Lahore', category: 'beard', page: 1 });
    expect(withFilter(next, { city: undefined })).toEqual({ category: 'beard', page: 1 });
  });

  it('removing the point removes radius and distance sort', () => {
    const near = parse('lat=31.5&lng=74.3&radiusKm=5&sort=distance');
    expect(withFilter(near, { lat: undefined, lng: undefined })).toEqual({ page: 1 });
  });

  it('builds page links that keep filters', () => {
    expect(hrefFor(withPage(parse('city=Lahore&openNow=true'), 2))).toBe(
      '/shops?city=Lahore&openNow=true&page=2',
    );
  });

  it('counts active filters', () => {
    expect(activeFilterCount(parse('q=fade&sort=rating'))).toBe(0);
    expect(activeFilterCount(parse('city=Lahore&minPrice=100&maxPrice=200&openNow=true'))).toBe(3);
  });
});
