'use client';

import type { UserRole } from '@barber/shared';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useMe } from '@/lib/queries/auth';

const TARGET: Record<UserRole, { href: string; label: string }> = {
  customer: { href: '/account/bookings', label: 'Go to my bookings' },
  barber: { href: '/barber', label: 'Go to my dashboard' },
  admin: { href: '/admin', label: 'Go to the admin panel' },
};

/** On /403: a way back to the signed-in user's own area (task 11.1). Renders nothing for guests. */
export function RoleHomeLink() {
  const { data: user } = useMe();
  if (!user) return null;
  return (
    <Button asChild variant="secondary" className="h-11 w-full sm:w-auto">
      <Link href={TARGET[user.role].href}>{TARGET[user.role].label}</Link>
    </Button>
  );
}
