import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const getSitemapShops = vi.hoisted(() => vi.fn());
vi.mock('@/lib/public-api', () => ({ getSitemapShops }));
vi.mock('next/server', () => ({ connection: () => Promise.resolve() }));

const { default: sitemap } = await import('./sitemap');
const { default: robots } = await import('./robots');

describe('sitemap.ts and robots.ts (task 11.2)', () => {
  beforeEach(() => {
    vi.stubEnv('APP_URL', 'https://barber.example/');
    getSitemapShops.mockReset();
  });
  afterEach(() => vi.unstubAllEnvs());

  it('includes static pages and shop URLs with lastModified', async () => {
    getSitemapShops.mockResolvedValue([
      { slug: 'fade-studio', updatedAt: '2026-11-20T10:00:00.000Z' },
    ]);
    const entries = await sitemap();
    const urls = entries.map((e) => e.url);
    expect(urls).toEqual(
      expect.arrayContaining([
        'https://barber.example',
        'https://barber.example/shops',
        'https://barber.example/about',
        'https://barber.example/privacy',
        'https://barber.example/shops/fade-studio',
      ]),
    );
    expect(entries.find((e) => e.url.endsWith('/fade-studio'))?.lastModified).toBe(
      '2026-11-20T10:00:00.000Z',
    );
    expect(urls.some((u) => u.includes('/account') || u.includes('/admin'))).toBe(false);
  });

  it('falls back to static entries when the API fails', async () => {
    getSitemapShops.mockRejectedValue(new Error('down'));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const entries = await sitemap();
    expect(entries).toHaveLength(7);
  });

  it('robots disallows private areas and points at the sitemap', () => {
    const result = robots();
    const rules = Array.isArray(result.rules) ? result.rules[0]! : result.rules;
    expect(rules.disallow).toEqual(
      expect.arrayContaining(['/account', '/barber', '/admin', '/api']),
    );
    expect(result.sitemap).toBe('https://barber.example/sitemap.xml');
  });
});
