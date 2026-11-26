import type { BookingActor, BookingStatus, KbDocumentStatus, ShopStatus, UserRole } from '../enums';
import type { Paginated } from '../schemas/pagination';
import type { ShopHoursDay } from '../types/barber';
import type { AdminAction, AdminTargetType } from './actions';

/** Response types of the admin routes (Phase 9). Times are ISO UTC strings. */

export type AdminLogEntry = {
  id: string;
  action: AdminAction;
  actionLabel: string;
  targetType: AdminTargetType;
  targetId: string | null;
  /** Snapshot written with the log row (shop name, user email…). */
  label: string;
  details: Record<string, unknown>;
  createdAt: string;
  admin: { id: string; name: string; email: string };
  targetHref: string | null;
};

// ---- 9.2 shops ----

export type AdminShopListItem = {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  area: string | null;
  status: ShopStatus;
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  ownerActive: boolean;
  submittedAt: string | null;
  approvedAt: string | null;
  avgRating: number;
  reviewCount: number;
  createdAt: string;
};

export type AdminShopCounts = Record<'pending' | 'approved' | 'rejected' | 'suspended', number>;

export type AdminShopList = {
  data: AdminShopListItem[];
  meta: { page: number; limit: number; total: number; counts: AdminShopCounts };
};

export type AdminShopDetail = AdminShopListItem & {
  description: string | null;
  phone: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  logoUrl: string | null;
  coverUrl: string | null;
  rejectReason: string | null;
  timezone: string;
  autoConfirm: boolean;
  minNoticeMin: number;
  maxDaysAhead: number;
  owner: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    isActive: boolean;
    emailVerified: boolean;
    createdAt: string;
  };
  hours: ShopHoursDay[];
  services: {
    id: string;
    name: string;
    categoryName: string | null;
    durationMin: number;
    price: number;
    isActive: boolean;
  }[];
  staff: { id: string; name: string; isActive: boolean; serviceCount: number }[];
  photos: { id: string; url: string; isHidden: boolean; sortOrder: number }[];
  bookingStats: { upcomingActive: number; completed: number; cancelled: number };
  history: AdminLogEntry[];
};

// ---- 9.3 users ----

export type AdminUserListItem = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  isActive: boolean;
  emailVerified: boolean;
  createdAt: string;
  lastLoginAt: string | null;
  shop: { id: string; name: string; status: ShopStatus } | null;
};

export type AdminUserDetail = AdminUserListItem & {
  stats: {
    bookingsTotal: number;
    bookingsUpcoming: number;
    reviews: number;
    /** Barbers: upcoming pending/confirmed bookings at their shop. */
    shopBookingsUpcoming: number;
  };
  history: AdminLogEntry[];
};

// ---- 9.4 moderation ----

export type AdminReviewItem = {
  id: string;
  rating: number;
  comment: string | null;
  barberReply: string | null;
  isHidden: boolean;
  reportCount: number;
  /** Reports since the last moderation. */
  newReportCount: number;
  moderatedAt: string | null;
  createdAt: string;
  shop: { id: string; name: string; slug: string };
  author: { id: string; name: string };
  /** Newest 5. Reporter identities stay private (Phase 7 rule). */
  reports: { reason: string | null; createdAt: string }[];
};

export type AdminPhotoItem = {
  id: string;
  url: string;
  isHidden: boolean;
  createdAt: string;
  shop: { id: string; name: string; slug: string; status: ShopStatus };
};

// ---- 9.5 stats ----

export type AdminStatsPoint = { date: string; bookings: number; cancelled: number };

export type AdminStats = {
  users: {
    total: number;
    customers: number;
    barbers: number;
    admins: number;
    inactive: number;
    newThisMonth: number;
  };
  shops: { pending: number; approved: number; rejected: number; suspended: number; drafts: number };
  bookings: { today: number; thisMonth: number; upcoming: number };
  series: { bucket: 'day' | 'month'; points: AdminStatsPoint[] };
  topShops: {
    id: string;
    name: string;
    slug: string;
    city: string | null;
    avgRating: number;
    reviewCount: number;
    bookingsThisMonth: number;
  }[];
  generatedAt: string;
};

// ---- 9.6 bookings ----

export type AdminBookingItem = {
  id: string;
  startsAt: string;
  endsAt: string;
  status: BookingStatus;
  totalPrice: number;
  isWalkIn: boolean;
  walkInName: string | null;
  note: string | null;
  cancelReason: string | null;
  cancelledBy: BookingActor | null;
  createdAt: string;
  shop: { id: string; name: string; slug: string; timezone: string };
  staff: { id: string; name: string };
  customer: { id: string; name: string; email: string; phone: string | null } | null;
  services: { name: string; price: number; durationMin: number }[];
};

// ---- 9.7 categories and cities ----

export type AdminCategory = {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  isActive: boolean;
  serviceCount: number;
};

export type AdminCity = {
  id: string;
  name: string;
  slug: string;
  sortOrder: number;
  isActive: boolean;
  shopCount: number;
};

export type City = { id: string; name: string; slug: string };

export type AdminUserList = Paginated<AdminUserListItem>;
export type AdminReviewList = Paginated<AdminReviewItem>;
export type AdminPhotoList = Paginated<AdminPhotoItem>;
export type AdminBookingList = Paginated<AdminBookingItem>;
export type AdminLogList = Paginated<AdminLogEntry>;

// ---- 10.4 chatbot knowledge base ----

export type AdminKbDocument = {
  id: string;
  title: string;
  mimeType: string | null;
  status: KbDocumentStatus;
  /** Safe message shown when indexing failed. */
  error: string | null;
  chunkCount: number;
  showInHelp: boolean;
  uploadedBy: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
};

export type AdminKbDocumentDetail = AdminKbDocument & { contentPreview: string };

export type AdminKbList = Paginated<AdminKbDocument>;

/** `GET /admin/chatbot/stats` (10.4 part; 10.8 adds the chat numbers). */
export type AdminChatbotOverview = {
  /** A model and an embedding key are configured. */
  enabled: boolean;
  /** Not in a provider cool-down (quota, overload). */
  available: boolean;
  kbDocuments: { indexed: number; processing: number; failed: number };
  shopsIndexed: number;
};

// ---- 10.8 chat logs ----

/** An assistant message with the question it answers. Name and role only, never contact details. */
export type AdminChatLogItem = {
  id: string;
  createdAt: string;
  question: string;
  answer: string;
  isUnanswered: boolean;
  rating: 1 | -1 | null;
  topScore: number | null;
  latencyMs: number | null;
  model: string | null;
  user: { id: string; name: string; role: UserRole } | null;
};

export type AdminChatLogDetail = AdminChatLogItem & {
  sources: {
    chunkId: string;
    title: string;
    url: string | null;
    type: 'kb' | 'shop';
    deleted: boolean;
  }[];
};

export type AdminChatLogList = Paginated<AdminChatLogItem>;

/** `GET /admin/chatbot/stats?days=7|30`. */
export type AdminChatStats = AdminChatbotOverview & {
  days: 7 | 30;
  questions: number;
  unanswered: number;
  /** 0–1. */
  unansweredRate: number;
  thumbsUp: number;
  thumbsDown: number;
  medianLatencyMs: number | null;
};
