import { z } from 'zod';
import { userRoleSchema } from '../enums';
import { emailSchema, passwordSchema, personNameSchema, phoneSchema } from './common';

/** Roles a person can pick on sign up. Admins are created only by the seed or another admin (FR-AUTH-01). */
export const REGISTER_ROLES = ['customer', 'barber'] as const;
export type RegisterRole = (typeof REGISTER_ROLES)[number];

export const registerSchema = z
  .object({
    role: z.enum(REGISTER_ROLES),
    name: personNameSchema,
    email: emailSchema,
    phone: phoneSchema,
    password: passwordSchema,
  })
  .strict();

/** No strength rules on login: old passwords must still work. */
export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1, 'Enter your password').max(72),
  })
  .strict();

export const forgotPasswordSchema = z.object({ email: emailSchema }).strict();

export const resetPasswordSchema = z
  .object({
    token: z.string().min(20).max(200),
    password: passwordSchema,
  })
  .strict();

/** `POST /auth/verify-email` (task 2.6). The token is the credential; no session needed. */
export const verifyEmailSchema = z.object({ token: z.string().min(1).max(200) }).strict();
export type VerifyEmailBody = z.output<typeof verifyEmailSchema>;

/** `POST /auth/change-password`. The new password must differ from the current one. */
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password').max(72),
    newPassword: passwordSchema,
  })
  .strict()
  .refine((body) => body.newPassword !== body.currentPassword, {
    message: 'Choose a password different from your current one',
    path: ['newPassword'],
  });

export type ChangePasswordBody = z.output<typeof changePasswordSchema>;

/** `PATCH /auth/me` (task 11.7): own name and phone. Email is not editable here. */
export const updateProfileSchema = z
  .object({
    name: personNameSchema,
    phone: phoneSchema.nullable(),
  })
  .strict();
export type UpdateProfileInput = z.input<typeof updateProfileSchema>;
export type UpdateProfileBody = z.output<typeof updateProfileSchema>;

export type RegisterInput = z.input<typeof registerSchema>;
export type RegisterBody = z.output<typeof registerSchema>;
export type LoginInput = z.input<typeof loginSchema>;
export type LoginBody = z.output<typeof loginSchema>;
export type ForgotPasswordBody = z.output<typeof forgotPasswordSchema>;
export type ResetPasswordBody = z.output<typeof resetPasswordSchema>;

/** The logged-in user as the API returns it. Never contains hashes. */
export const authUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string(),
  phone: z.string().nullable(),
  role: userRoleSchema,
  avatarUrl: z.string().nullable(),
  emailVerified: z.boolean(),
  /** False for a Google-only account (task 11.6): the profile page hides "Change password". */
  hasPassword: z.boolean(),
  createdAt: z.string(),
});

export type AuthUser = z.infer<typeof authUserSchema>;

export type AuthResponse = { user: AuthUser };

/** Body of 202/200 responses that only carry a message (forgot and reset password). */
export type MessageResponse = { message: string };
