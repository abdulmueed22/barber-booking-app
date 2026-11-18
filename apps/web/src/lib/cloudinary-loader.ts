'use client';

/** An `f_auto,q_auto,w_<n>` segment that `cloudinaryImageUrl` may already have added. */
const EXISTING_TRANSFORM = /\/image\/upload\/f_auto,q_auto,w_\d+\//;

/**
 * next/image loader (next.config `images.loaderFile`). Cloudinary resizes and picks the format
 * itself (ARCHITECTURE §9), so the browser asks Cloudinary for each srcset width directly instead
 * of going through the Next.js image optimizer. Other URLs pass through unchanged.
 */
export default function cloudinaryLoader({
  src,
  width,
}: {
  src: string;
  width: number;
  quality?: number;
}): string {
  if (!src.startsWith('https://res.cloudinary.com/') || !src.includes('/image/upload/')) {
    return src;
  }
  const clean = src.replace(EXISTING_TRANSFORM, '/image/upload/');
  return clean.replace('/image/upload/', `/image/upload/f_auto,q_auto,w_${width}/`);
}
