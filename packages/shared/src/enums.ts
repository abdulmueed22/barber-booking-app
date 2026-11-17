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
