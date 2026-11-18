'use client';

import { changePasswordSchema, passwordSchema } from '@barber/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { FormAlert } from '@/components/auth/form-alert';
import { PasswordInput } from '@/components/auth/password-input';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { ApiError, api } from '@/lib/api';
import { apiErrorMessage, applyServerErrors } from '@/lib/form-errors';

const formSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password').max(72),
    newPassword: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: 'The passwords do not match',
    path: ['confirmPassword'],
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    message: 'Choose a password different from your current one',
    path: ['newPassword'],
  });

type Values = z.infer<typeof formSchema>;
const FIELDS = ['currentPassword', 'newPassword'] as const;

/** Current, new and confirm. Other devices are logged out; this one stays in (spec 3.9). */
export function ChangePasswordForm() {
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<Values>({
    resolver: zodResolver(formSchema),
    mode: 'onTouched',
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const body = changePasswordSchema.parse({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      await api.post('/api/v1/auth/change-password', body);
      form.reset();
      toast.success('Password changed. Other devices were logged out.');
    } catch (error) {
      if (error instanceof ApiError && error.code === 'WRONG_PASSWORD') {
        form.setError(
          'currentPassword',
          { type: 'server', message: 'Your current password is incorrect' },
          { shouldFocus: true },
        );
        return;
      }
      if (!applyServerErrors(error, form.setError, FIELDS)) setFormError(apiErrorMessage(error));
    }
  });

  const describedBy = (name: keyof Values, hint = false) =>
    [hint ? `${name}-hint` : null, errors[name] ? `${name}-error` : null]
      .filter(Boolean)
      .join(' ') || undefined;

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex flex-col gap-5">
      {formError ? <FormAlert message={formError} /> : null}
      <FieldGroup className="gap-5">
        <Field data-invalid={!!errors.currentPassword}>
          <FieldLabel htmlFor="currentPassword">Current password</FieldLabel>
          <PasswordInput
            id="currentPassword"
            autoComplete="current-password"
            aria-invalid={!!errors.currentPassword}
            aria-describedby={describedBy('currentPassword')}
            {...form.register('currentPassword')}
          />
          <FieldError id="currentPassword-error" errors={[errors.currentPassword]} />
        </Field>
        <Field data-invalid={!!errors.newPassword}>
          <FieldLabel htmlFor="newPassword">New password</FieldLabel>
          <PasswordInput
            id="newPassword"
            autoComplete="new-password"
            aria-invalid={!!errors.newPassword}
            aria-describedby={describedBy('newPassword', true)}
            {...form.register('newPassword')}
          />
          <FieldDescription id="newPassword-hint">
            8–72 characters with a letter and a number
          </FieldDescription>
          <FieldError id="newPassword-error" errors={[errors.newPassword]} />
        </Field>
        <Field data-invalid={!!errors.confirmPassword}>
          <FieldLabel htmlFor="confirmPassword">Confirm new password</FieldLabel>
          <PasswordInput
            id="confirmPassword"
            autoComplete="new-password"
            aria-invalid={!!errors.confirmPassword}
            aria-describedby={describedBy('confirmPassword')}
            {...form.register('confirmPassword')}
          />
          <FieldError id="confirmPassword-error" errors={[errors.confirmPassword]} />
        </Field>
      </FieldGroup>
      <Button type="submit" className="w-fit" disabled={isSubmitting} aria-busy={isSubmitting}>
        {isSubmitting ? (
          <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
        ) : null}
        Change password
      </Button>
    </form>
  );
}
