import { describe, expect, it } from 'vitest';
import { shopMetadata } from '@/lib/shop-metadata';
import { makePublicShop } from '@/test/fixtures';
import { DEFAULT_OG_IMAGE } from '@/lib/seo';

describe('shopMetadata', () => {
  it('metadata uses shop name description and cover', () => {
    const meta = shopMetadata(
      makePublicShop({
        description: 'Classic cuts and hot towel shaves in the heart of Gulberg.',
        coverUrl: 'https://res.cloudinary.com/demo/image/upload/cover.jpg',
      }),
    );
    expect(meta.title).toBe('Fade Studio');
    expect(meta.description).toBe('Classic cuts and hot towel shaves in the heart of Gulberg.');
    expect(meta.alternates?.canonical).toBe('/shops/fade-studio');
    expect(meta.openGraph).toMatchObject({
      title: 'Fade Studio',
      images: [
        { url: 'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_1200/cover.jpg' },
      ],
    });
  });

  it('metadata falls back to area and city description', () => {
    const meta = shopMetadata(makePublicShop());
    expect(meta.description).toBe(
      'Fade Studio in Gulberg, Lahore. See services, prices and open hours, and book online.',
    );
    // No cover or photo: the site's default share image (task 11.2).
    expect(meta.openGraph).toMatchObject({ images: [DEFAULT_OG_IMAGE] });
  });

  it('uses the first photo without a cover and trims long descriptions', () => {
    const meta = shopMetadata(
      makePublicShop({
        description: 'word '.repeat(80),
        photos: [{ id: 'p1', url: 'https://res.cloudinary.com/demo/image/upload/p1.jpg' }],
      }),
    );
    expect((meta.description ?? '').length).toBeLessThanOrEqual(155);
    expect(meta.description).toMatch(/…$/);
    expect(JSON.stringify(meta.openGraph)).toContain('p1.jpg');
  });
});
