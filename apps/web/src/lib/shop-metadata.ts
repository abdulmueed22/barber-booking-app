import type { PublicShop } from '@barber/shared';
import type { Metadata } from 'next';
import { cloudinaryImageUrl } from '@/lib/cloudinary';
import { pageOpenGraph } from '@/lib/seo';

const MAX_DESCRIPTION = 155;

function trimTo(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), 0) || cut.length)}…`;
}

/** Title, description, canonical and Open Graph tags of a shop page (NFR-09). */
export function shopMetadata(shop: PublicShop): Metadata {
  const place = [shop.area, shop.city].filter(Boolean).join(', ');
  const description = shop.description
    ? trimTo(shop.description, MAX_DESCRIPTION)
    : `${shop.name}${place ? ` in ${place}` : ''}. See services, prices and open hours, and book online.`;
  const image = shop.coverUrl ?? shop.photos[0]?.url ?? null;
  return {
    title: shop.name,
    description,
    alternates: { canonical: `/shops/${shop.slug}` },
    openGraph: pageOpenGraph(
      shop.name,
      description,
      `/shops/${shop.slug}`,
      image ? [{ url: cloudinaryImageUrl(image, 1200), alt: shop.name }] : undefined,
    ),
  };
}
