import type { MetadataRoute } from 'next';
import { siteUrl } from '@/lib/site-url';

/** Private areas and auth pages stay out of search (task 11.2). */
export const DISALLOWED = [
  '/account',
  '/book',
  '/barber',
  '/admin',
  '/api',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
] as const;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', allow: '/', disallow: [...DISALLOWED] },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
