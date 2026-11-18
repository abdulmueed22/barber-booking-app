import { describe, expect, it } from 'vitest';
import { checkImageFile, cloudinaryImageUrl } from './cloudinary';

describe('cloudinaryImageUrl', () => {
  it('adds transform to cloudinary url', () => {
    expect(
      cloudinaryImageUrl('https://res.cloudinary.com/demo/image/upload/v1/shops/a.jpg', 640),
    ).toBe('https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,w_640/v1/shops/a.jpg');
  });

  it('leaves other urls untouched', () => {
    expect(cloudinaryImageUrl('https://example.com/a.jpg', 640)).toBe('https://example.com/a.jpg');
  });
});

describe('checkImageFile', () => {
  it('accepts a small png', () => {
    expect(checkImageFile(new File(['x'], 'a.png', { type: 'image/png' }))).toBeNull();
  });

  it('rejects a gif', () => {
    expect(checkImageFile(new File(['x'], 'a.gif', { type: 'image/gif' }))).toBe(
      'Use a JPG, PNG or WebP image',
    );
  });
});
