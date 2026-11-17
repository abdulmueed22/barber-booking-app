'use client';

import { passwordSchema } from '@barber/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { FormAlert } from '@/components/auth/form-alert';
import { PasswordInput } from '@/components/auth/password-input';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { ApiError } from '@/lib/api';
import { applyServerErrors, authErrorMessage } from '@/lib/form-errors';
import { useResetPassword } from '@/lib/queries/auth';

const linkClass =
  'cursor-pointer rounded-sm font-medium text-brand underline-offset-4 transition-colors duration-200 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none';

/** Browser-only form: the API checks the token and the password rules again. */
const resetFormSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((values) => values.password === values.confirm, {
    path: ['confirm'],
    message: 'Passwords do not match',
  });

type ResetFormValues = z.infer<typeof resetFormSchema>;

export function ResetPasswordForm() {
  const router = useRouter();
  const token = useSearchParams().get('token');
  const reset = useResetPassword();
  const [formError, setFormError] = useState<string | null>(null);
  const [tokenInvalid, setTokenInvalid] = useState(false);
  const [navigating, setNavigating] = useState(false);

  const form = useForm<ResetFormValues>({
    resolver: zodResolver(resetFormSchema),
    mode: 'onTouched',
    defaultValues: { password: '', confirm: '' },
  });
  const { errors } = form.formState;
  const busy = reset.isPending || navigating;

  if (!token) {
    return (
      <div className="flex flex-col gap-4">
        <FormAlert message="This reset link is invalid." />
        <Button asChild size="lg" className="w-full">
          <Link href="/forgot-password">Request a new link</Link>
        </Button>
      </div>
    );
  }

  const onSubmit = form.handleSubmit(({ password }) => {
    if (busy) return;
    setFormError(null);
    setTokenInvalid(false);
    reset.mutate(
      { token, password },
      {
        onSuccess: ({ message }) => {
          setNavigating(true);
          toast.success(message);
          router.replace('/login');
        },
        onError: (error) => {
          if (error instanceof ApiError && error.code === 'RESET_TOKEN_INVALID') {
            setTokenInvalid(true);
          }
          if (!applyServerErrors(error, form.setError, ['password'])) {
            setFormError(authErrorMessage(error));
          }
        },
      },
    );
  });

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex flex-col gap-6">
      {formError && (
        <FormAlert message={formError}>
          {tokenInvalid && (
            <Link href="/forgot-password" className={linkClass}>
              Request a new link
            </Link>
          )}
        </FormAlert>
      )}

      <Field data-invalid={!!errors.password}>
        <FieldLabel htmlFor="password">New password</FieldLabel>
        <PasswordInput
          id="password"
          autoComplete="new-password"
          aria-invalid={!!errors.password}
          aria-describedby={['password-hint', errors.password ? 'password-error' : '']
            .filter(Boolean)
            .join(' ')}
          {...form.register('password')}
        />
        <FieldDescription id="password-hint">
          8–72 characters with a letter and a number
        </FieldDescription>
        <FieldError id="password-error" errors={[errors.password]} />
      </Field>

      <Field data-invalid={!!errors.confirm}>
        <FieldLabel htmlFor="confirm">Confirm password</FieldLabel>
        <PasswordInput
          id="confirm"
          autoComplete="new-password"
          aria-invalid={!!errors.confirm}
          aria-describedby={errors.confirm ? 'confirm-error' : undefined}
          {...form.register('confirm')}
        />
        <FieldError id="confirm-error" errors={[errors.confirm]} />
      </Field>

      <Button type="submit" size="lg" className="w-full" disabled={busy} aria-busy={busy}>
        {busy && <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}
        {busy ? 'Saving…' : 'Set new password'}
      </Button>
    </form>
  );
}
