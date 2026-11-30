'use client';

import { registerSchema, type RegisterBody, type RegisterInput } from '@barber/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { FormAlert } from '@/components/auth/form-alert';
import { GoogleSignIn } from '@/components/auth/google-button';
import { PasswordInput } from '@/components/auth/password-input';
import { RoleChoice } from '@/components/auth/role-choice';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { ApiError } from '@/lib/api';
import { postAuthTarget, safeNext } from '@/lib/auth-routes';
import { applyServerErrors, authErrorMessage } from '@/lib/form-errors';
import { useRegister } from '@/lib/queries/auth';

const FIELDS = ['role', 'name', 'email', 'phone', 'password'] as const;

const linkClass =
  'cursor-pointer rounded-sm font-medium text-brand underline-offset-4 transition-colors duration-200 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none';

export function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get('next');
  const register = useRegister();
  const [formError, setFormError] = useState<string | null>(null);
  const [navigating, setNavigating] = useState(false);

  const form = useForm<RegisterInput, unknown, RegisterBody>({
    resolver: zodResolver(registerSchema),
    mode: 'onTouched',
    defaultValues: {
      role: searchParams.get('role') === 'barber' ? 'barber' : 'customer',
      name: '',
      email: '',
      phone: '',
      password: '',
    },
  });
  const { errors } = form.formState;
  const role = useWatch({ control: form.control, name: 'role' });
  const busy = register.isPending || navigating;
  const emailTaken =
    errors.email?.type === 'server' &&
    register.error instanceof ApiError &&
    register.error.code === 'EMAIL_TAKEN';

  const onSubmit = form.handleSubmit((body) => {
    if (busy) return;
    setFormError(null);
    register.mutate(body, {
      onSuccess: ({ user }) => {
        setNavigating(true);
        router.replace(postAuthTarget(next, user.role));
        router.refresh();
      },
      onError: (error) => {
        if (!applyServerErrors(error, form.setError, FIELDS)) {
          setFormError(authErrorMessage(error));
        }
      },
    });
  });

  const safe = safeNext(next);
  const loginHref = safe ? `/login?next=${encodeURIComponent(safe)}` : '/login';
  const describedBy = (name: string, hint?: boolean) =>
    [hint ? `${name}-hint` : null, errors[name as keyof typeof errors] ? `${name}-error` : null]
      .filter(Boolean)
      .join(' ') || undefined;

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex flex-col gap-6">
      {formError && <FormAlert message={formError} />}

      <Controller
        control={form.control}
        name="role"
        render={({ field }) => <RoleChoice value={field.value} onChange={field.onChange} />}
      />

      <GoogleSignIn next={next} role={role} />

      <FieldGroup className="gap-5">
        <Field data-invalid={!!errors.name}>
          <FieldLabel htmlFor="name">Full name</FieldLabel>
          <Input
            id="name"
            autoComplete="name"
            aria-invalid={!!errors.name}
            aria-describedby={describedBy('name')}
            {...form.register('name')}
          />
          <FieldError id="name-error" errors={[errors.name]} />
        </Field>

        <Field data-invalid={!!errors.email}>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            aria-invalid={!!errors.email}
            aria-describedby={describedBy('email')}
            {...form.register('email')}
          />
          <FieldError id="email-error">
            {errors.email?.message && (
              <>
                {errors.email.message}
                {emailTaken && (
                  <>
                    {' '}
                    <Link href={loginHref} className={linkClass}>
                      Log in instead
                    </Link>
                  </>
                )}
              </>
            )}
          </FieldError>
        </Field>

        <Field data-invalid={!!errors.phone}>
          <FieldLabel htmlFor="phone">Phone</FieldLabel>
          <Input
            id="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            aria-invalid={!!errors.phone}
            aria-describedby={describedBy('phone', true)}
            {...form.register('phone')}
          />
          <FieldDescription id="phone-hint">e.g. 0300 1234567</FieldDescription>
          <FieldError id="phone-error" errors={[errors.phone]} />
        </Field>

        <Field data-invalid={!!errors.password}>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            aria-invalid={!!errors.password}
            aria-describedby={describedBy('password', true)}
            {...form.register('password')}
          />
          <FieldDescription id="password-hint">
            8–72 characters with a letter and a number
          </FieldDescription>
          <FieldError id="password-error" errors={[errors.password]} />
        </Field>
      </FieldGroup>

      <Button type="submit" size="lg" className="w-full" disabled={busy} aria-busy={busy}>
        {busy && <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />}
        {busy
          ? 'Creating account…'
          : role === 'barber'
            ? 'Create barber account'
            : 'Create account'}
      </Button>

      <p className="text-center text-muted-foreground">
        Already have an account?{' '}
        <Link href={loginHref} className={linkClass}>
          Log in
        </Link>
      </p>
    </form>
  );
}
