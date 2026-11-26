import { formatPrice } from '@barber/shared';
import type { ChunkMetadata } from '../../db/schema';

/**
 * One text document per public shop for the chatbot (task 10.3, SRS §4.1). Pure. Only public profile fields: never
 * the owner's email or phone, customer data, bookings, review texts, time off or free slots.
 */

export type ShopForIndex = {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  area: string | null;
  address: string | null;
  timezone: string;
  avgRating: number;
  reviewCount: number;
  services: {
    name: string;
    price: number;
    durationMin: number;
    category: { name: string; slug: string } | null;
  }[];
  /** weekday 0 = Sunday … 6 = Saturday; times as `HH:MM[:SS]`. */
  hours: { weekday: number; opensAt: string | null; closesAt: string | null; isClosed: boolean }[];
  staff: string[];
};

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** Monday first, the way people read a week. */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

const hhmm = (t: string) => t.slice(0, 5);
const lower = (s: string | null) => (s ? s.trim().toLowerCase() : undefined);

export function shopUrl(slug: string): string {
  return `/shops/${slug}`;
}

function hoursLine(shop: ShopForIndex, weekday: number): string {
  const row = shop.hours.find((h) => h.weekday === weekday);
  const day = DAYS[weekday]!;
  if (!row || row.isClosed || !row.opensAt || !row.closesAt) return `${day} closed`;
  return `${day} ${hhmm(row.opensAt)} to ${hhmm(row.closesAt)}`;
}

export function buildShopDocument(shop: ShopForIndex): { text: string; metadata: ChunkMetadata } {
  const place = [shop.area, shop.city].filter(Boolean).join(', ');
  const categories = [
    ...new Set(shop.services.map((s) => s.category?.name).filter((n): n is string => !!n)),
  ];
  const lines = [shop.name];
  if (place) lines.push(`Area: ${place}`);
  if (shop.address) lines.push(`Address: ${shop.address}`);
  lines.push(
    shop.reviewCount > 0
      ? `Rating: ${shop.avgRating.toFixed(1)} out of 5 from ${shop.reviewCount} review${shop.reviewCount === 1 ? '' : 's'}`
      : 'Rating: No reviews yet',
  );
  if (categories.length) lines.push(`Categories: ${categories.join(', ')}`);
  if (shop.services.length) {
    lines.push('Services:');
    for (const s of shop.services) {
      lines.push(`- ${s.name}: ${formatPrice(s.price)}, ${s.durationMin} min`);
    }
  }
  lines.push(`Opening hours (${shop.timezone}):`);
  for (const weekday of WEEK_ORDER) lines.push(hoursLine(shop, weekday));
  if (shop.staff.length) lines.push(`Staff: ${shop.staff.join(', ')}`);
  lines.push(`Book online: ${shopUrl(shop.slug)}`);

  const tags = new Set<string>();
  for (const s of shop.services) {
    tags.add(s.name.trim().toLowerCase());
    if (s.category) {
      tags.add(s.category.slug.toLowerCase());
      tags.add(s.category.name.trim().toLowerCase());
    }
  }
  const prices = shop.services.map((s) => s.price);
  const metadata: ChunkMetadata = {
    url: shopUrl(shop.slug),
    slug: shop.slug,
    serviceTags: [...tags],
  };
  const city = lower(shop.city);
  const area = lower(shop.area);
  if (city) metadata.city = city;
  if (area) metadata.area = area;
  if (prices.length) {
    metadata.minPrice = Math.min(...prices);
    metadata.maxPrice = Math.max(...prices);
  }
  return { text: lines.join('\n'), metadata };
}
