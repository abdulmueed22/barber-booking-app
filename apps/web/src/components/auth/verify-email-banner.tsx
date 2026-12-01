'use client';

import { Loader2, MailWarning } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ApiError } from '@/lib/api';
import { useMe, useResendVerification } from '@/lib/queries/auth';
import { cn } from '@/lib/utils';

const SENT_MS = 60_000;

/** "Resend link" button: shows "Sent" for 60 s after success, a toast on error or rate limit. */
function ResendButton() {
  const resend = useResendVerification();
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!sent) return;
    const timer = setTimeout(() => setSent(false), SENT_MS);
    return () => clearTimeout(timer);
  }, [sent]);

  const onClick = () => {
    resend.mutate(undefined, {
      onSuccess: () => {
        setSent(true);
        toast.success('We sent a new verification link.');
      },
      onError: (error) =>
        toast.error(
          error instanceof ApiError && error.status === 429
            ? error.message
            : 'Could not send a new link. Try again.',
        ),
    });
  };

  return (
    <Button
      type="button"
      variant="outline"
      onClick={onClick}
      disabled={resend.isPending || sent}
      aria-busy={resend.isPending}
      className="min-h-11 shrink-0 border-warning-foreground/60 bg-transparent text-warning-foreground hover:bg-warning-foreground/10 hover:text-warning-foreground focus-visible:ring-warning-foreground/60"
    >
      {resend.isPending && (
        <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
      )}
      {sent ? 'Sent' : 'Resend link'}
    </Button>
  );
}

/**
 * Task 2.6: shown while the logged-in user's email is unverified. Not dismissible, because booking depends on it.
 * `bar` sits full width under the site header; `inline` is a rounded box inside page content.
 */
export function VerifyEmailBanner({
  variant = 'bar',
  className,
}: {
  variant?: 'bar' | 'inline';
  className?: string;
}) {
  const { data: user } = useMe();
  if (!user || user.emailVerified) return null;

  const content = (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <p className="flex min-w-0 flex-1 basis-60 items-start gap-2 text-sm sm:text-base">
        <MailWarning aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
        <span>
          {user.role === 'customer'
            ? 'Verify your email to book appointments.'
            : 'Please verify your email address.'}{' '}
          We sent a link to <span className="font-semibold break-all">{user.email}</span>.
        </span>
      </p>
      <ResendButton />
    </div>
  );

  return (
    <div
      role="status"
      className={cn(
        'bg-warning text-warning-foreground',
        variant === 'bar' ? 'w-full' : 'rounded-xl p-4 shadow-sm',
        className,
      )}
    >
      {variant === 'bar' ? <div className="mx-auto max-w-6xl px-4 py-3">{content}</div> : content}
    </div>
  );
}
