import type { Metadata } from 'next';

/** The default share image, drawn by `app/og/route.tsx` (task 11.2). */
export const DEFAULT_OG_IMAGE = {
  url: '/og',
  width: 1200,
  height: 630,
  alt: 'Barber Booking: book your next haircut',
} as const;

/**
 * Open Graph tags for a page. A page's `openGraph` replaces the parent's whole object, so every page that sets one
 * repeats the default image (or passes its own).
 */
export function pageOpenGraph(
  title: string,
  description: string,
  path: string,
  image: NonNullable<NonNullable<Metadata['openGraph']>['images']> = [DEFAULT_OG_IMAGE],
): NonNullable<Metadata['openGraph']> {
  return {
    title,
    description,
    url: path,
    type: 'website',
    siteName: 'Barber Booking',
    images: image,
  };
}
