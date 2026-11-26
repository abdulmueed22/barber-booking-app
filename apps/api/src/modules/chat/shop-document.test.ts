import { describe, expect, it } from 'vitest';
import { buildShopDocument, type ShopForIndex } from './shop-document';

const shop: ShopForIndex = {
  id: '00000000-0000-4000-8000-000000000001',
  slug: 'fade-studio',
  name: 'Fade Studio',
  city: ' Lahore ',
  area: 'Gulberg',
  address: '12 Main Boulevard',
  timezone: 'Asia/Karachi',
  avgRating: 4.567,
  reviewCount: 23,
  services: [
    {
      name: 'Classic haircut',
      price: 800,
      durationMin: 30,
      category: { name: 'Haircut', slug: 'haircut' },
    },
    { name: 'Beard trim', price: 500, durationMin: 20, category: { name: 'Beard', slug: 'beard' } },
  ],
  hours: [
    { weekday: 1, opensAt: '10:00:00', closesAt: '20:00:00', isClosed: false },
    { weekday: 0, opensAt: null, closesAt: null, isClosed: true },
  ],
  staff: ['Ali', 'Usman'],
};

describe('buildShopDocument', () => {
  const { text, metadata } = buildShopDocument(shop);

  it('lists services with prices and durations', () => {
    expect(text).toContain('- Classic haircut: PKR 800, 30 min');
    expect(text).toContain('- Beard trim: PKR 500, 20 min');
    expect(text).toContain('Categories: Haircut, Beard');
    expect(text).toContain('Rating: 4.6 out of 5 from 23 reviews');
    expect(text).toContain('Staff: Ali, Usman');
    expect(text).toContain('Book online: /shops/fade-studio');
  });

  it('marks closed days and days without hours, Monday first', () => {
    const hoursBlock = text.slice(text.indexOf('Opening hours (Asia/Karachi):'));
    const lines = hoursBlock.split('\n').slice(1, 8);
    expect(lines[0]).toBe('Monday 10:00 to 20:00');
    expect(lines[1]).toBe('Tuesday closed');
    expect(lines[6]).toBe('Sunday closed');
  });

  it('never contains owner contact data', () => {
    expect(text).not.toMatch(/@|phone|03\d{9}/i);
  });

  it('metadata has lower-cased city and area, tags, price range and the url', () => {
    expect(metadata).toEqual({
      url: '/shops/fade-studio',
      slug: 'fade-studio',
      city: 'lahore',
      area: 'gulberg',
      serviceTags: ['classic haircut', 'haircut', 'beard trim', 'beard'],
      minPrice: 500,
      maxPrice: 800,
    });
  });

  it('a shop without reviews or services still builds', () => {
    const empty = buildShopDocument({ ...shop, reviewCount: 0, services: [], staff: [] });
    expect(empty.text).toContain('Rating: No reviews yet');
    expect(empty.text).not.toContain('Services:');
    expect(empty.metadata.minPrice).toBeUndefined();
  });
});
