import { ShieldAlert } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { RoleHomeLink } from '@/components/auth/role-home-link';
import { SwitchAccountButton } from '@/components/auth/switch-account-button';
import { CenteredCard } from '@/components/layout/centered-page';
import { Button } from '@/components/ui/button';

export const metadata: Metadata = { title: 'Access denied', robots: { index: false } };

/** Where proxy.ts sends a logged-in user who opens another role's area. */
export default function ForbiddenPage() {
  return (
    <CenteredCard
      icon={<ShieldAlert aria-hidden="true" className="size-12 text-muted-foreground" />}
      title="You don't have access to this page"
      description="This area is for a different type of account."
    >
      <div className="flex flex-col flex-wrap gap-3 sm:flex-row">
        <RoleHomeLink />
        <Button asChild className="h-11 w-full sm:w-auto">
          <Link href="/">Go to home page</Link>
        </Button>
        <SwitchAccountButton />
      </div>
    </CenteredCard>
  );
}
