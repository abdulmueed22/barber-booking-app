import { z } from 'zod';
import { latitudeSchema, longitudeSchema, phoneSchema } from './common';

export const shopNameSchema = z
  .string('Enter the shop name')
  .trim()
  .min(2, 'Enter at least 2 characters')
  .max(120, 'Use at most 120 characters');

export const shopDescriptionSchema = z.string().trim().max(2000, 'Use at most 2000 characters');

export const createShopSchema = z
  .object({
    name: shopNameSchema,
    description: shopDescriptionSchema.optional(),
    phone: phoneSchema,
  })
  .strict();

const hasAnyKey = (value: object) => Object.values(value).some((v) => v !== undefined);

export const updateShopSchema = z
  .object({
    name: shopNameSchema.optional(),
    description: shopDescriptionSchema.nullable().optional(),
    phone: phoneSchema.optional(),
    address: z
      .string('Enter the street address')
      .trim()
      .min(5, 'Enter at least 5 characters')
      .max(300, 'Use at most 300 characters')
      .optional(),
    city: z
      .string('Enter the city')
      .trim()
      .min(2, 'Enter at least 2 characters')
      .max(80, 'Use at most 80 characters')
      .optional(),
    area: z.string().trim().max(80, 'Use at most 80 characters').nullable().optional(),
    lat: latitudeSchema.optional(),
    lng: longitudeSchema.optional(),
    autoConfirm: z.boolean().optional(),
    /** Up to 7 days. */
    minNoticeMin: z.number().int().min(0).max(10_080).optional(),
    maxDaysAhead: z.number().int().min(1).max(365).optional(),
  })
  .strict()
  .refine((v) => (v.lat === undefined) === (v.lng === undefined), {
    message: 'Send latitude and longitude together',
    path: ['lat'],
  })
  .refine(hasAnyKey, { message: 'Send at least one field' });

export type CreateShopInput = z.input<typeof createShopSchema>;
export type CreateShopBody = z.output<typeof createShopSchema>;
export type UpdateShopInput = z.input<typeof updateShopSchema>;
export type UpdateShopBody = z.output<typeof updateShopSchema>;

/** Items `POST /barber/shop/submit` can report as missing (`details.missing`). */
export const SHOP_REQUIRED_ITEMS = [
  'phone',
  'address',
  'city',
  'location',
  'hours',
  'services',
] as const;
export type ShopRequiredItem = (typeof SHOP_REQUIRED_ITEMS)[number];

/** `GET /geocode?q=`: the address text to look up. */
export const geocodeQuerySchema = z
  .object({
    q: z
      .string('Enter an address')
      .trim()
      .min(3, 'Enter at least 3 characters')
      .max(300, 'Use at most 300 characters'),
  })
  .strict();
export type GeocodeQuery = z.output<typeof geocodeQuerySchema>;
