import { z } from 'zod';
import {
  bookingStatusSchema,
  kbDocumentStatusSchema,
  shopStatusSchema,
  userRoleSchema,
} from '../enums';
import { isoDateSchema, uuidSchema } from '../schemas/common';
import { MAX_PAGE_LIMIT } from '../schemas/pagination';
import { adminActionSchema, adminTargetTypeSchema } from './actions';

/** Request schemas of the admin routes (Phase 9). */

const page = z.coerce.number().int().min(1).default(1);
const limit = (fallback: number) =>
  z.coerce.number().int().min(1).max(MAX_PAGE_LIMIT).default(fallback);

/** Free-text search, trimmed; an empty value means "no filter". */
const searchSchema = z
  .string()
  .trim()
  .max(100, 'Use at most 100 characters')
  .transform((s) => (s === '' ? undefined : s))
  .optional();

export const SHOP_REASON_MIN = 10;
export const REASON_MAX = 500;

/** Shop reject and suspend: the barber reads it, so it must say something. */
export const adminReasonSchema = z
  .string('Enter a reason')
  .trim()
  .min(SHOP_REASON_MIN, `Use at least ${SHOP_REASON_MIN} characters`)
  .max(REASON_MAX, `Use at most ${REASON_MAX} characters`);

/** User and content moderation reasons: for the audit log only. */
export const shortReasonSchema = z
  .string('Enter a reason')
  .trim()
  .min(3, 'Use at least 3 characters')
  .max(REASON_MAX, `Use at most ${REASON_MAX} characters`);

export const adminIdParamsSchema = z.object({ id: uuidSchema });

/** `from`/`to` dates, inclusive, at most `maxDays` apart. */
function dateRange<T extends z.ZodRawShape>(shape: T, maxDays?: number) {
  return z
    .object({ ...shape, from: isoDateSchema.optional(), to: isoDateSchema.optional() })
    .strict()
    .superRefine((v, ctx) => {
      const { from, to } = v as { from?: string; to?: string };
      if (from && to) {
        if (to < from) {
          ctx.addIssue({ code: 'custom', path: ['to'], message: 'End date is before start date' });
          return;
        }
        const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
        if (maxDays !== undefined && days > maxDays) {
          ctx.addIssue({ code: 'custom', path: ['to'], message: `Pick at most ${maxDays} days` });
        }
      }
    });
}

// ---- 9.2 shops ----

export const adminShopListQuerySchema = z
  .object({ status: shopStatusSchema.default('pending'), q: searchSchema, page, limit: limit(20) })
  .strict();
export type AdminShopListQuery = z.output<typeof adminShopListQuerySchema>;

export const shopReasonBodySchema = z.object({ reason: adminReasonSchema }).strict();
export type ShopReasonBody = z.output<typeof shopReasonBodySchema>;

// ---- 9.3 users ----

export const adminUserListQuerySchema = z
  .object({
    q: searchSchema,
    role: userRoleSchema.optional(),
    status: z.enum(['active', 'inactive']).optional(),
    page,
    limit: limit(20),
  })
  .strict();
export type AdminUserListQuery = z.output<typeof adminUserListQuerySchema>;

export const updateUserStatusSchema = z
  .object({ isActive: z.boolean(), reason: shortReasonSchema.optional() })
  .strict()
  .refine((v) => v.isActive || v.reason !== undefined, {
    path: ['reason'],
    message: 'Enter a reason to deactivate this account',
  });
export type UpdateUserStatusBody = z.output<typeof updateUserStatusSchema>;

// ---- 9.4 moderation ----

export const adminReviewListQuerySchema = z
  .object({ view: z.enum(['reported', 'hidden']).default('reported'), page, limit: limit(20) })
  .strict();
export type AdminReviewListQuery = z.output<typeof adminReviewListQuerySchema>;

export const moderateReviewSchema = z
  .object({ action: z.enum(['hide', 'unhide', 'keep']), reason: shortReasonSchema.optional() })
  .strict()
  .refine((v) => v.action !== 'hide' || v.reason !== undefined, {
    path: ['reason'],
    message: 'Enter a reason to hide this review',
  });
export type ModerateReviewBody = z.output<typeof moderateReviewSchema>;

export const adminPhotoListQuerySchema = z
  .object({
    view: z.enum(['visible', 'hidden']).default('visible'),
    shopId: uuidSchema.optional(),
    page,
    limit: limit(24),
  })
  .strict();
export type AdminPhotoListQuery = z.output<typeof adminPhotoListQuerySchema>;

export const moderatePhotoSchema = z
  .object({ action: z.enum(['hide', 'unhide']), reason: shortReasonSchema.optional() })
  .strict();
export type ModeratePhotoBody = z.output<typeof moderatePhotoSchema>;

// ---- 9.5 stats ----

export const STATS_RANGES = ['30d', '90d', '12m'] as const;
export type StatsRange = (typeof STATS_RANGES)[number];
export const adminStatsQuerySchema = z
  .object({ range: z.enum(STATS_RANGES).default('30d') })
  .strict();

// ---- 9.6 bookings ----

export const adminBookingListQuerySchema = dateRange(
  {
    shopId: uuidSchema.optional(),
    status: bookingStatusSchema.optional(),
    q: searchSchema,
    page,
    limit: limit(20),
  },
  366,
);
export type AdminBookingListQuery = z.output<typeof adminBookingListQuerySchema>;

// ---- 9.7 categories and cities ----

const sortOrderSchema = z.coerce.number().int().min(0).max(999);
const catalogName = (max: number) =>
  z
    .string('Enter a name')
    .trim()
    .min(2, 'Use at least 2 characters')
    .max(max, `Use at most ${max} characters`);
const hasAnyKey = (v: object) => Object.values(v).some((x) => x !== undefined);

export const createCategorySchema = z
  .object({ name: catalogName(60), sortOrder: sortOrderSchema.default(0) })
  .strict();
export const updateCategorySchema = z
  .object({
    name: catalogName(60).optional(),
    sortOrder: sortOrderSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(hasAnyKey, 'Change at least one field');
export const createCitySchema = z
  .object({ name: catalogName(80), sortOrder: sortOrderSchema.default(0) })
  .strict();
export const updateCitySchema = z
  .object({
    name: catalogName(80).optional(),
    sortOrder: sortOrderSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(hasAnyKey, 'Change at least one field');
export type CreateCatalogBody = z.output<typeof createCategorySchema>;
export type UpdateCatalogBody = z.output<typeof updateCategorySchema>;
export type CatalogItemInput = z.input<typeof createCategorySchema>;

// ---- 9.8 logs ----

export const adminLogListQuerySchema = dateRange({
  adminId: uuidSchema.optional(),
  action: adminActionSchema.optional(),
  targetType: adminTargetTypeSchema.optional(),
  targetId: uuidSchema.optional(),
  page,
  limit: limit(25),
});
export type AdminLogListQuery = z.output<typeof adminLogListQuerySchema>;

// ---- 10.4 chatbot knowledge base ----

export const adminKbListQuerySchema = z
  .object({ status: kbDocumentStatusSchema.optional(), q: searchSchema, page, limit: limit(20) })
  .strict();
export type AdminKbListQuery = z.output<typeof adminKbListQuerySchema>;

export const kbTitleSchema = z
  .string('Enter a title')
  .trim()
  .min(3, 'Use at least 3 characters')
  .max(200, 'Use at most 200 characters');

/** Multipart text fields arrive as strings. */
const formBoolean = z.enum(['true', 'false']).transform((v) => v === 'true');

/** The text fields sent with `POST /admin/chatbot/kb` next to the `file` part. */
export const kbUploadFieldsSchema = z
  .object({
    title: kbTitleSchema.optional(),
    showInHelp: formBoolean.default(true),
  })
  .strict();
export type KbUploadFields = z.output<typeof kbUploadFieldsSchema>;

export const updateKbDocumentSchema = z
  .object({ title: kbTitleSchema.optional(), showInHelp: z.boolean().optional() })
  .strict()
  .refine((v) => v.title !== undefined || v.showInHelp !== undefined, {
    message: 'Send at least one field',
  });
export type UpdateKbDocumentBody = z.output<typeof updateKbDocumentSchema>;

// ---- 10.8 chat logs ----

export const CHAT_LOG_FILTERS = ['all', 'unanswered', 'up', 'down', 'unrated'] as const;
export type ChatLogFilter = (typeof CHAT_LOG_FILTERS)[number];

export const adminChatLogQuerySchema = dateRange({
  filter: z.enum(CHAT_LOG_FILTERS).default('all'),
  q: searchSchema,
  page,
  limit: limit(25),
});
export type AdminChatLogQuery = z.output<typeof adminChatLogQuerySchema>;

export const CHAT_STATS_DAYS = [7, 30] as const;
export const adminChatStatsQuerySchema = z
  .object({
    days: z.coerce
      .number()
      .pipe(z.union([z.literal(7), z.literal(30)]))
      .default(7),
  })
  .strict();
export type AdminChatStatsQuery = z.output<typeof adminChatStatsQuerySchema>;
