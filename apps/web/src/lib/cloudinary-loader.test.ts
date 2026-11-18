import { describe, expect, it } from 'vitest';
import cloudinaryLoader from '@/lib/cloudinary-loader';
import { cloudinaryImageUrl } from '@/lib/cloudinary';

const RAW = 'https://res.cloudinary.com/demo/image/upload/v1/shops/a.jpg';

describe('cloudinaryLoader', () => {
  it('adds the requested width', () => {
    expect(cloudinaryLoader({ src: RAW, width: 828 })).toBe(
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_828/v1/shops/a.jpg',
    );
  });

  it('replaces a width already added by cloudinaryImageUrl', () => {
    expect(cloudinaryLoader({ src: cloudinaryImageUrl(RAW, 640), width: 384 })).toBe(
      'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_384/v1/shops/a.jpg',
    );
  });

  it('leaves other urls untouched', () => {
    expect(cloudinaryLoader({ src: '/logo.png', width: 64 })).toBe('/logo.png');
  });
});
