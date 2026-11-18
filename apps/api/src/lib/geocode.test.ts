import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GeocodeUnavailableError, createNominatimGeocoder } from './geocode';

const okBody = [{ lat: '31.5204', lon: '74.3587', display_name: 'Mall Road, Lahore, Pakistan' }];

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('createNominatimGeocoder', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends user agent and country filter', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse(okBody));
    const geocoder = createNominatimGeocoder({
      userAgent: 'app (a@b.c)',
      countryCodes: 'pk',
      fetchFn,
    });

    const results = await geocoder.search(' Mall Road Lahore ');

    expect(results).toEqual([
      { lat: 31.5204, lng: 74.3587, displayName: 'Mall Road, Lahore, Pakistan' },
    ]);
    const [url, init] = fetchFn.mock.calls[0] as [URL, RequestInit];
    expect(url.searchParams.get('countrycodes')).toBe('pk');
    expect(url.searchParams.get('q')).toBe('Mall Road Lahore');
    expect(url.searchParams.get('format')).toBe('jsonv2');
    expect((init.headers as Record<string, string>)['User-Agent']).toBe('app (a@b.c)');
  });

  it('second call waits 1 s', async () => {
    const fetchFn = vi.fn().mockImplementation(() => Promise.resolve(jsonResponse(okBody)));
    const geocoder = createNominatimGeocoder({ userAgent: 'x', countryCodes: 'pk', fetchFn });

    await geocoder.search('first');
    const second = geocoder.search('second');
    await vi.advanceTimersByTimeAsync(999);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await second;
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('returns cached result without fetch', async () => {
    const fetchFn = vi.fn().mockImplementation(() => Promise.resolve(jsonResponse(okBody)));
    const geocoder = createNominatimGeocoder({ userAgent: 'x', countryCodes: 'pk', fetchFn });

    await geocoder.search('Mall Road');
    await geocoder.search('  mall road ');
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('caches empty results', async () => {
    const fetchFn = vi.fn().mockImplementation(() => Promise.resolve(jsonResponse([])));
    const geocoder = createNominatimGeocoder({ userAgent: 'x', countryCodes: 'pk', fetchFn });

    expect(await geocoder.search('nowhere')).toEqual([]);
    expect(await geocoder.search('nowhere')).toEqual([]);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('maps timeout to GeocodeUnavailable', async () => {
    const fetchFn = vi.fn().mockRejectedValue(new DOMException('timed out', 'TimeoutError'));
    const geocoder = createNominatimGeocoder({ userAgent: 'x', countryCodes: 'pk', fetchFn });

    await expect(geocoder.search('slow')).rejects.toBeInstanceOf(GeocodeUnavailableError);
  });

  it('maps a non-200 answer to GeocodeUnavailable and does not cache it', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ error: 'busy' }, 503))
      .mockResolvedValueOnce(jsonResponse(okBody));
    const geocoder = createNominatimGeocoder({
      userAgent: 'x',
      countryCodes: 'pk',
      fetchFn,
      minIntervalMs: 0,
    });

    await expect(geocoder.search('busy')).rejects.toBeInstanceOf(GeocodeUnavailableError);
    await expect(geocoder.search('busy')).resolves.toHaveLength(1);
  });

  it('evicts oldest beyond 500 entries', async () => {
    const fetchFn = vi.fn().mockImplementation(() => Promise.resolve(jsonResponse([])));
    const geocoder = createNominatimGeocoder({
      userAgent: 'x',
      countryCodes: 'pk',
      fetchFn,
      minIntervalMs: 0,
      cacheMax: 500,
    });

    for (let i = 0; i <= 500; i += 1) await geocoder.search(`query ${i}`);
    expect(fetchFn).toHaveBeenCalledTimes(501);
    await geocoder.search('query 500');
    expect(fetchFn).toHaveBeenCalledTimes(501);
    await geocoder.search('query 0');
    expect(fetchFn).toHaveBeenCalledTimes(502);
  });
});
