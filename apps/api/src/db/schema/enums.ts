import {
  BOOKING_ACTORS,
  BOOKING_STATUSES,
  CHAT_ROLES,
  CHUNK_SOURCE_TYPES,
  KB_DOCUMENT_STATUSES,
  SHOP_STATUSES,
  USER_ROLES,
} from '@barber/shared';
import { pgEnum } from 'drizzle-orm/pg-core';

export const userRole = pgEnum('user_role', USER_ROLES);
export const shopStatus = pgEnum('shop_status', SHOP_STATUSES);
export const bookingStatus = pgEnum('booking_status', BOOKING_STATUSES);
export const bookingActor = pgEnum('booking_actor', BOOKING_ACTORS);
export const kbDocumentStatus = pgEnum('kb_document_status', KB_DOCUMENT_STATUSES);
export const chunkSourceType = pgEnum('chunk_source_type', CHUNK_SOURCE_TYPES);
export const chatRole = pgEnum('chat_role', CHAT_ROLES);
