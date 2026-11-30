import { z } from 'zod';
import { durationMinSchema, moneySchema, personNameSchema, uuidSchema } from './common';

const hasAnyKey = (value: object) => Object.values(value).some((v) => v !== undefined);

/** A list of ids where each id appears once (duplicates were a 409 from the DB before; Phase 3 review). */
const uniqueIds = (max: number) =>
  z
    .array(uuidSchema)
    .max(max)
    .refine((ids) => new Set(ids).size === ids.length, 'Each id may appear once');

const serviceNameSchema = z
  .string('Enter the service name')
  .trim()
  .min(2, 'Enter at least 2 characters')
  .max(100, 'Use at most 100 characters');
const serviceDescriptionSchema = z.string().trim().max(500, 'Use at most 500 characters');

export const createServiceSchema = z
  .object({
    name: serviceNameSchema,
    description: serviceDescriptionSchema.optional(),
    categoryId: uuidSchema.nullable().optional(),
    durationMin: durationMinSchema,
    price: moneySchema,
    isActive: z.boolean().default(true),
    /** Staff who offer it. Left out = every active staff member (spec 3.5 rule 2). */
    staffIds: uniqueIds(50).optional(),
  })
  .strict();

/** No defaults here: a partial update must never reset a field the client did not send. */
export const updateServiceSchema = z
  .object({
    name: serviceNameSchema.optional(),
    description: serviceDescriptionSchema.nullable().optional(),
    categoryId: uuidSchema.nullable().optional(),
    durationMin: durationMinSchema.optional(),
    price: moneySchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(hasAnyKey, { message: 'Send at least one field' });

export type CreateServiceInput = z.input<typeof createServiceSchema>;
export type CreateServiceBody = z.output<typeof createServiceSchema>;
export type UpdateServiceBody = z.output<typeof updateServiceSchema>;

/** New order of a whole list (services or gallery photos). */
export const reorderSchema = z
  .object({ ids: z.array(uuidSchema).min(1).max(200) })
  .strict()
  .refine((body) => new Set(body.ids).size === body.ids.length, {
    message: 'Each id may appear once',
    path: ['ids'],
  });
export type ReorderBody = z.output<typeof reorderSchema>;

export const createStaffSchema = z
  .object({
    name: personNameSchema,
    serviceIds: uniqueIds(200).default([]),
    photoPublicId: z.string().min(1).max(255).nullable().optional(),
  })
  .strict();

export const updateStaffSchema = z
  .object({
    name: personNameSchema.optional(),
    serviceIds: uniqueIds(200).optional(),
    photoPublicId: z.string().min(1).max(255).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine(hasAnyKey, { message: 'Send at least one field' });

export type CreateStaffInput = z.input<typeof createStaffSchema>;
export type CreateStaffBody = z.output<typeof createStaffSchema>;
export type UpdateStaffBody = z.output<typeof updateStaffSchema>;
