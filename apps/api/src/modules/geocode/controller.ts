import type { GeocodeQuery, GeocodeResult } from '@barber/shared';
import type { RequestHandler } from 'express';
import { AppError } from '../../lib/errors';
import { GeocodeUnavailableError, type Geocoder } from '../../lib/geocode';

export function createGeocodeController(geocoder: Geocoder) {
  const search: RequestHandler = async (req, res) => {
    const { q } = req.validated!.query as GeocodeQuery;
    let results: GeocodeResult[];
    try {
      results = await geocoder.search(q);
    } catch (error) {
      if (error instanceof GeocodeUnavailableError) {
        req.log.warn({ message: error.message }, 'Geocoding failed');
        throw new AppError(503, 'GEOCODE_UNAVAILABLE', 'Map search is unavailable right now');
      }
      throw error;
    }
    res.json({ results });
  };

  return { search };
}
