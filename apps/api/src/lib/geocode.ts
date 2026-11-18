import type { GeocodeResult } from '@barber/shared';

/** Nominatim failed, timed out or answered with an error. Never cached. */
export class GeocodeUnavailableError extends Error {
  override name = 'GeocodeUnavailableError';
}

export interface Geocoder {
  search(query: string): Promise<GeocodeResult[]>;
}

export type NominatimOptions = {
  userAgent: string;
  countryCodes: string;
  fetchFn?: typeof fetch;
  /** Nominatim usage policy: at most 1 request per second for the whole app. */
  minIntervalMs?: number;
  timeoutMs?: number;
  cacheTtlMs?: number;
  cacheMax?: number;
};

const ENDPOINT = 'https://nominatim.openstreetmap.org/search';

type NominatimItem = { lat?: unknown; lon?: unknown; display_name?: unknown };

function toResults(body: unknown): GeocodeResult[] {
  if (!Array.isArray(body)) throw new GeocodeUnavailableError('Unexpected Nominatim response');
  const results: GeocodeResult[] = [];
  for (const item of body as NominatimItem[]) {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (Number.isFinite(lat) && Number.isFinite(lng) && typeof item.display_name === 'string') {
      results.push({ lat, lng, displayName: item.display_name });
    }
  }
  return results.slice(0, 5);
}

/**
 * Nominatim search with one shared queue (calls at least `minIntervalMs` apart across all users)
 * and an in-memory cache (24 h, 500 entries, oldest dropped first). No Redis (CLAUDE.md §4).
 */
export function createNominatimGeocoder({
  userAgent,
  countryCodes,
  fetchFn = fetch,
  minIntervalMs = 1000,
  timeoutMs = 5000,
  cacheTtlMs = 24 * 60 * 60 * 1000,
  cacheMax = 500,
}: NominatimOptions): Geocoder {
  const cache = new Map<string, { at: number; results: GeocodeResult[] }>();
  let queue: Promise<unknown> = Promise.resolve();
  let lastCallAt = Number.NEGATIVE_INFINITY;

  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  async function callUpstream(query: string): Promise<GeocodeResult[]> {
    const url = new URL(ENDPOINT);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('limit', '5');
    url.searchParams.set('countrycodes', countryCodes);
    url.searchParams.set('q', query);
    let response: Response;
    try {
      response = await fetchFn(url, {
        headers: { 'User-Agent': userAgent, Accept: 'application/json' },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      throw new GeocodeUnavailableError(
        error instanceof Error ? error.message : 'Nominatim request failed',
      );
    }
    if (!response.ok) throw new GeocodeUnavailableError(`Nominatim answered ${response.status}`);
    try {
      return toResults(await response.json());
    } catch (error) {
      if (error instanceof GeocodeUnavailableError) throw error;
      throw new GeocodeUnavailableError('Nominatim sent invalid JSON');
    }
  }

  function remember(key: string, results: GeocodeResult[]) {
    cache.delete(key);
    cache.set(key, { at: Date.now(), results });
    while (cache.size > cacheMax) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
  }

  return {
    async search(query) {
      const key = query.trim().toLowerCase();
      const hit = cache.get(key);
      if (hit && Date.now() - hit.at < cacheTtlMs) return hit.results;

      const run = queue.then(async () => {
        const wait = lastCallAt + minIntervalMs - Date.now();
        if (wait > 0) await sleep(wait);
        lastCallAt = Date.now();
        return callUpstream(query.trim());
      });
      queue = run.catch(() => undefined);
      const results = await run;
      remember(key, results);
      return results;
    },
  };
}
