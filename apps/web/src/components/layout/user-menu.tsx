'use client';

import { initials } from '@/lib/format';
import { USER_ROLE_LABELS, type AuthUser, type UserRole } from '@barber/shared';
import {
  CalendarDays,
  Heart,
  LayoutDashboard,
  LogOut,
  Shield,
  Star,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidebarThemeToggle } from '@/components/layout/theme-toggle';
import { Skeleton } from '@/components/ui/skeleton';
import { useLogout, useMe } from '@/lib/queries/auth';

type MenuLink = { href: string; label: string; icon: LucideIcon };

/** Links that pages from later phases fill in; they 404 until those pages exist. */
const ROLE_LINKS: Record<UserRole, MenuLink[]> = {
  customer: [
    { href: '/account/bookings', label: 'My bookings', icon: CalendarDays },
    { href: '/account/reviews', label: 'My reviews', icon: Star },
    { href: '/account/favourites', label: 'Favourites', icon: Heart },
    { href: '/account/profile', label: 'Profile', icon: UserRound },
  ],
  barber: [{ href: '/barber', label: 'Dashboard', icon: LayoutDashboard }],
  admin: [{ href: '/admin', label: 'Admin panel', icon: Shield }],
};

export { initials };

/** Ghost button readable on the charcoal header. */
const onDarkGhost =
  'text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground focus-visible:ring-ring/70';

function AccountMenu({ user }: { user: AuthUser }) {
  const router = useRouter();
  const logout = useLogout();

  const onLogout = () => {
    logout.mutate(undefined, {
      onSuccess: () => {
        toast.success('You are logged out');
        router.replace('/');
        router.refresh();
      },
      onError: () => {
        toast.error('Could not log out. Please try again.');
      },
    });
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Account menu for ${user.name}`}
          className="flex size-11 cursor-pointer items-center justify-center rounded-full transition-colors duration-200 outline-none hover:bg-primary-foreground/10 focus-visible:ring-[3px] focus-visible:ring-ring/70"
        >
          <Avatar className="size-9">
            {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt="" />}
            <AvatarFallback className="bg-brand font-semibold text-brand-foreground">
              {initials(user.name)}
            </AvatarFallback>
          </Avatar>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="flex flex-col gap-0.5 font-normal">
          <span className="truncate font-semibold">{user.name}</span>
          <span className="truncate text-sm text-muted-foreground">{user.email}</span>
          <span className="text-xs font-medium text-brand">{USER_ROLE_LABELS[user.role]}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {ROLE_LINKS[user.role].map(({ href, label, icon: Icon }) => (
          <DropdownMenuItem key={href} asChild className="min-h-11 cursor-pointer">
            <Link href={href}>
              <Icon aria-hidden="true" />
              {label}
            </Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <SidebarThemeToggle>
          {({ label, icon, onToggle, disabled }) => (
            <DropdownMenuItem
              className="min-h-11 cursor-pointer"
              disabled={disabled}
              onSelect={(event) => {
                // Keep the menu open, so the change is visible right away.
                event.preventDefault();
                onToggle();
              }}
            >
              {icon}
              {label}
            </DropdownMenuItem>
          )}
        </SidebarThemeToggle>
        <DropdownMenuItem
          className="min-h-11 cursor-pointer"
          disabled={logout.isPending}
          onSelect={onLogout}
        >
          <LogOut aria-hidden="true" />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Right side of the site header: skeleton while loading, guest buttons, or the account menu. */
export function UserMenu() {
  const { data: user, isPending } = useMe();

  if (isPending) {
    return (
      <div role="status" aria-label="Loading account">
        <Skeleton className="size-9 rounded-full bg-primary-foreground/20" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex items-center gap-1 sm:gap-2">
        {/* Tighter padding below 640 px so the header fits at 360 px; targets stay 44 px tall. */}
        <Button asChild variant="ghost" className={`${onDarkGhost} h-11 px-2.5 sm:px-4`}>
          <Link href="/login">Log in</Link>
        </Button>
        <Button
          asChild
          className="h-11 bg-brand px-3 text-brand-foreground hover:bg-brand/90 sm:px-4"
        >
          <Link href="/register">Sign up</Link>
        </Button>
      </div>
    );
  }

  return <AccountMenu user={user} />;
}
