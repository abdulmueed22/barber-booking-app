import type { PublicShop } from '@barber/shared';

/**
 * schema.org `HairSalon` data for a shop page (task 11.2). Serialised for a `<script type="application/ld+json">`;
 * `<` is escaped so shop text can never close the script tag.
 */
export function shopJsonLd(shop: PublicShop, origin: string): string {
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'HairSalon',
    name: shop.name,
    url: `${origin}/shops/${shop.slug}`,
  };
  if (shop.description) data.description = shop.description;
  if (shop.phone) data.telephone = shop.phone;
  const image = shop.coverUrl ?? shop.photos[0]?.url;
  if (image) data.image = image;
  if (shop.address || shop.city) {
    data.address = {
      '@type': 'PostalAddress',
      ...(shop.address ? { streetAddress: shop.address } : {}),
      ...(shop.city ? { addressLocality: shop.city } : {}),
      ...(shop.area ? { addressRegion: shop.area } : {}),
      addressCountry: 'PK',
    };
  }
  if (shop.lat !== null && shop.lng !== null) {
    data.geo = { '@type': 'GeoCoordinates', latitude: shop.lat, longitude: shop.lng };
  }
  if (shop.reviewCount > 0) {
    data.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: shop.avgRating,
      reviewCount: shop.reviewCount,
      bestRating: 5,
      worstRating: 1,
    };
  }
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
