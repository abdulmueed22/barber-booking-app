import {
  BOOKING_ACTORS,
  BOOKING_STATUSES,
  CHAT_ROLES,
  CHUNK_SOURCE_TYPES,
  KB_DOCUMENT_STATUSES,
  SHOP_STATUSES,
  USER_ROLES,
} from '@barber/shared';
import { describe, expect, it } from 'vitest';
import {
  bookingActor,
  bookingStatus,
  chatRole,
  chunkSourceType,
  kbDocumentStatus,
  shopStatus,
  userRole,
} from './enums';

describe('Postgres enums', () => {
  it('pg enums use the shared tuples', () => {
    expect(userRole.enumValues).toEqual([...USER_ROLES]);
    expect(shopStatus.enumValues).toEqual([...SHOP_STATUSES]);
    expect(bookingStatus.enumValues).toEqual([...BOOKING_STATUSES]);
    expect(bookingActor.enumValues).toEqual([...BOOKING_ACTORS]);
    expect(kbDocumentStatus.enumValues).toEqual([...KB_DOCUMENT_STATUSES]);
    expect(chunkSourceType.enumValues).toEqual([...CHUNK_SOURCE_TYPES]);
    expect(chatRole.enumValues).toEqual([...CHAT_ROLES]);
  });
});
