'use client';

import { Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useLogout } from '@/lib/queries/auth';

/** Logs out, then opens /login so the user can sign in with another account. */
export function SwitchAccountButton() {
  const router = useRouter();
  const logout = useLogout();

  const onClick = () => {
    logout.mutate(undefined, {
      onSuccess: () => {
        router.replace('/login');
        router.refresh();
      },
      onError: () => {
        toast.error('Could not log out. Please try again.');
      },
    });
  };

  return (
    <Button
      type="button"
      variant="outline"
      className="w-full sm:w-auto"
      onClick={onClick}
      disabled={logout.isPending}
      aria-busy={logout.isPending}
    >
      {logout.isPending && (
        <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
      )}
      Switch account
    </Button>
  );
}
