/**
 * Absolute origin of the web app, from `APP_URL` (server-only; task 11.2). Used for `metadataBase`, the sitemap and
 * robots.txt. Never has a trailing slash.
 */
export function siteUrl(): string {
  return (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
}
