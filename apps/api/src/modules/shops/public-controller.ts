import type { PaginationQuery, ShopSearchQuery } from '@barber/shared';
import type { RequestHandler, Response } from 'express';
import type { PublicShopService } from './public-service';

/** Public answers are the same for every visitor, so short shared caching is safe. */
const cachePublic = (res: Response) => res.set('Cache-Control', 'public, max-age=60');

export function createPublicShopController(service: PublicShopService) {
  const search: RequestHandler = async (req, res) => {
    cachePublic(res).json(await service.search(req.validated!.query as ShopSearchQuery));
  };
  const cities: RequestHandler = async (_req, res) => {
    cachePublic(res).json(await service.cities());
  };
  /** Crawlers read it rarely and it changes slowly: one hour of shared caching (task 11.2). */
  const sitemap: RequestHandler = async (_req, res) => {
    res.set('Cache-Control', 'public, max-age=3600').json(await service.sitemap());
  };
  const profile: RequestHandler = async (req, res) => {
    const { slug } = req.validated!.params as { slug: string };
    cachePublic(res).json(await service.profile(slug));
  };
  const reviews: RequestHandler = async (req, res) => {
    const { id } = req.validated!.params as { id: string };
    cachePublic(res).json(await service.reviews(id, req.validated!.query as PaginationQuery));
  };
  return { search, cities, sitemap, profile, reviews };
}
