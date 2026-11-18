import type { ShopStatus } from '../enums';

/** Response types of the barber's own routes (Phase 3). Cloudinary public ids are never returned. */

export type ShopHoursDay = {
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number;
  isClosed: boolean;
  /** `HH:mm`, shop-local. Null on closed days. */
  opensAt: string | null;
  closesAt: string | null;
};

export type ShopPhoto = {
  id: string;
  url: string;
  sortOrder: number;
  /** Hidden by an admin. Still listed for the owner. */
  isHidden: boolean;
};

export type MyShop = {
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
  status: ShopStatus;
  rejectReason: string | null;
  submittedAt: string | null;
  approvedAt: string | null;
  autoConfirm: boolean;
  minNoticeMin: number;
  maxDaysAhead: number;
  timezone: string;
  avgRating: number;
  reviewCount: number;
  hours: ShopHoursDay[];
  photos: ShopPhoto[];
  counts: { activeServices: number; activeStaff: number };
};

export type Category = { id: string; name: string; slug: string };

export type ServiceItem = {
  id: string;
  name: string;
  description: string | null;
  categoryId: string | null;
  categoryName: string | null;
  durationMin: number;
  price: number;
  isActive: boolean;
  sortOrder: number;
  staffIds: string[];
};

export type StaffMember = {
  id: string;
  name: string;
  photoUrl: string | null;
  isActive: boolean;
  isOwner: boolean;
  serviceIds: string[];
  services: { id: string; name: string }[];
};

export type TimeOffItem = {
  id: string;
  staffId: string | null;
  /** Null for shop-wide time off. */
  staffName: string | null;
  startsAt: string;
  endsAt: string;
  reason: string | null;
};

export type UploadSignature = {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  folder: string;
  allowedFormats: string;
  signature: string;
  maxBytes: number;
};

export type GeocodeResult = { lat: number; lng: number; displayName: string };

export type ListResponse<T> = { data: T[] };
