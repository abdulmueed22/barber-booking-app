import { describe, expect, it } from 'vitest';
import { makePublicShop } from '@/test/fixtures';
import { shopJsonLd } from './shop-jsonld';

const ORIGIN = 'https://barber.example';

describe('shopJsonLd', () => {
  it('describes the shop as a HairSalon with its URL', () => {
    const data = JSON.parse(shopJsonLd(makePublicShop(), ORIGIN)) as Record<string, unknown>;
    expect(data).toMatchObject({
      '@type': 'HairSalon',
      name: 'Fade Studio',
      url: `${ORIGIN}/shops/${makePublicShop().slug}`,
    });
  });

  it('omits aggregateRating with no reviews', () => {
    const data = JSON.parse(shopJsonLd(makePublicShop({ reviewCount: 0 }), ORIGIN)) as object;
    expect(data).not.toHaveProperty('aggregateRating');
    const rated = JSON.parse(
      shopJsonLd(makePublicShop({ reviewCount: 4, avgRating: 4.5 }), ORIGIN),
    ) as { aggregateRating: { ratingValue: number } };
    expect(rated.aggregateRating.ratingValue).toBe(4.5);
  });

  it('escapes </script>', () => {
    const json = shopJsonLd(makePublicShop({ description: '</script><script>alert(1)' }), ORIGIN);
    expect(json).not.toContain('</script>');
    expect(json).toContain('\\u003c/script>');
  });
});
