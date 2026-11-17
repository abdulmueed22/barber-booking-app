import { z } from 'zod';

/**
 * Domain enum values. These tuples are the single source of truth:
 * the API's Postgres enums (pgEnum) and the Zod schemas are both built from them.
 */
export const USER_ROLES = ['customer', 'barber', 'admin'] as const;
export const SHOP_STATUSES = ['pending', 'approved', 'rejected', 'suspended'] as const;
export const BOOKING_STATUSES = [
  'pending',
  'confirmed',
  'completed',
  'cancelled',
  'no_show',
] as const;
/** Who cancelled a booking (`bookings.cancelled_by`). */
export const BOOKING_ACTORS = ['customer', 'barber', 'admin', 'system'] as const;
export const KB_DOCUMENT_STATUSES = ['processing', 'indexed', 'failed'] as const;
export const CHUNK_SOURCE_TYPES = ['kb', 'shop'] as const;
export const CHAT_ROLES = ['user', 'assistant'] as const;

export type UserRole = (typeof USER_ROLES)[number];
export type ShopStatus = (typeof SHOP_STATUSES)[number];
export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export type BookingActor = (typeof BOOKING_ACTORS)[number];
export type KbDocumentStatus = (typeof KB_DOCUMENT_STATUSES)[number];
export type ChunkSourceType = (typeof CHUNK_SOURCE_TYPES)[number];
export type ChatRole = (typeof CHAT_ROLES)[number];

/** Statuses that occupy a staff member's time (the `no_staff_overlap` constraint uses the same set). */
export const ACTIVE_BOOKING_STATUSES = [
  'pending',
  'confirmed',
] as const satisfies readonly BookingStatus[];

export const userRoleSchema = z.enum(USER_ROLES);
export const shopStatusSchema = z.enum(SHOP_STATUSES);
export const bookingStatusSchema = z.enum(BOOKING_STATUSES);
export const bookingActorSchema = z.enum(BOOKING_ACTORS);
export const kbDocumentStatusSchema = z.enum(KB_DOCUMENT_STATUSES);
export const chunkSourceTypeSchema = z.enum(CHUNK_SOURCE_TYPES);
export const chatRoleSchema = z.enum(CHAT_ROLES);

/** Display labels for status badges. Always show the label with the badge colour (CLAUDE.md §5). */
export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  pending: 'Pending',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  no_show: 'No-show',
};

export const SHOP_STATUS_LABELS: Record<ShopStatus, string> = {
  pending: 'Pending approval',
  approved: 'Approved',
  rejected: 'Rejected',
  suspended: 'Suspended',
};

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  customer: 'Customer',
  barber: 'Barber',
  admin: 'Admin',
};
