import { z } from 'zod';

/** Admin audit trail (task 9.1). `admin_logs.action` is varchar(60), validated by this list in code. */
export const ADMIN_ACTIONS = [
  'shop.approve',
  'shop.reject',
  'shop.suspend',
  'shop.reactivate',
  'user.deactivate',
  'user.reactivate',
  'review.hide',
  'review.unhide',
  'review.keep',
  'photo.hide',
  'photo.unhide',
  'category.create',
  'category.update',
  'city.create',
  'city.update',
  'kb.upload',
  'kb.replace',
  'kb.update',
  'kb.reindex',
  'kb.delete',
  'chatbot.reindex_shops',
] as const;
export type AdminAction = (typeof ADMIN_ACTIONS)[number];
export const adminActionSchema = z.enum(ADMIN_ACTIONS);

export const ADMIN_ACTION_LABELS: Record<AdminAction, string> = {
  'shop.approve': 'Approved shop',
  'shop.reject': 'Rejected shop',
  'shop.suspend': 'Suspended shop',
  'shop.reactivate': 'Reactivated shop',
  'user.deactivate': 'Deactivated user',
  'user.reactivate': 'Reactivated user',
  'review.hide': 'Hid review',
  'review.unhide': 'Unhid review',
  'review.keep': 'Kept review',
  'photo.hide': 'Hid photo',
  'photo.unhide': 'Unhid photo',
  'category.create': 'Added category',
  'category.update': 'Updated category',
  'city.create': 'Added city',
  'city.update': 'Updated city',
  'kb.upload': 'Uploaded KB document',
  'kb.replace': 'Replaced KB document',
  'kb.update': 'Updated KB document',
  'kb.reindex': 'Re-indexed KB document',
  'kb.delete': 'Deleted KB document',
  'chatbot.reindex_shops': 'Re-indexed all shops',
};

export const ADMIN_TARGET_TYPES = [
  'shop',
  'user',
  'review',
  'photo',
  'category',
  'city',
  'kb_document',
] as const;
export type AdminTargetType = (typeof ADMIN_TARGET_TYPES)[number];
export const adminTargetTypeSchema = z.enum(ADMIN_TARGET_TYPES);

/** Stats, bookings and log filters span many shops, so they use one platform time zone (spec 9 shared contracts). */
export const PLATFORM_TIMEZONE = 'Asia/Karachi';

/** Where a log row's target lives in the admin panel, or null when there is no page for it. */
export function adminTargetHref(targetType: string, targetId: string | null): string | null {
  switch (targetType) {
    case 'shop':
      return targetId ? `/admin/shops/${targetId}` : null;
    case 'user':
      return targetId ? `/admin/users/${targetId}` : null;
    case 'review':
      return '/admin/reviews?view=hidden';
    case 'photo':
      return '/admin/reviews?tab=photos';
    case 'category':
    case 'city':
      return '/admin/categories';
    case 'kb_document':
      return '/admin/chatbot';
    default:
      return null;
  }
}
