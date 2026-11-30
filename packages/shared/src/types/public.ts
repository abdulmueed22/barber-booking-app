import type { ShopSort } from '../schemas/public';
import type { BookingRules } from './booking';
import type { ShopHoursDay } from './barber';

/** Response types of the public routes (Phase 4). Public ids and owner data are never returned. */

export type ShopCard = {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  area: string | null;
  coverUrl: string | null;
  logoUrl: string | null;
  avgRating: number;
  reviewCount: number;
  /** Lowest bookable service price (within the category filter, when one is set). */
  minPrice: number | null;
  isOpenNow: boolean;
  /** Set only when the search sends lat/lng. */
  distanceKm: number | null;
  lat: number | null;
  lng: number | null;
  /** Category names of bookable services, in category order. */
  categories: string[];
};

export type ShopSearchResponse = {
  data: ShopCard[];
  meta: { page: number; limit: number; total: number; sort: ShopSort };
};

export type CityOption = { city: string; shopCount: number };

/** `GET /shops/sitemap` (task 11.2): every public shop for `sitemap.xml`. */
export type SitemapShop = { slug: string; updatedAt: string };

/** Shop-wide time off, shown on the profile. */
export type ShopClosure = { startsAt: string; endsAt: string; reason: string | null };

export type PublicService = {
  id: string;
  name: string;
  description: string | null;
  durationMin: number;
  price: number;
  categoryId: string | null;
  categoryName: string | null;
  /** Active staff who offer it. */
  staffIds: string[];
};

export type PublicStaff = {
  id: string;
  name: string;
  photoUrl: string | null;
  serviceIds: string[];
};

export type PublicShop = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  area: string | null;
  lat: number | null;
  lng: number | null;
  logoUrl: string | null;
  coverUrl: string | null;
  avgRating: number;
  reviewCount: number;
  timezone: string;
  /** Phase 5: the booking flow needs these before any slot request. */
  bookingRules: BookingRules;
  isOpenNow: boolean;
  hours: ShopHoursDay[];
  closures: ShopClosure[];
  photos: { id: string; url: string }[];
  services: PublicService[];
  staff: PublicStaff[];
};

export type PublicReview = {
  id: string;
  rating: number;
  comment: string | null;
  /** "Ali H." — never the full name. */
  authorName: string;
  createdAt: string;
  barberReply: string | null;
  barberRepliedAt: string | null;
};
