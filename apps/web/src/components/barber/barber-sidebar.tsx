'use client';

import { SHOP_STATUS_LABELS, type MyShop } from '@barber/shared';
import {
  CalendarDays,
  ClipboardList,
  Clock,
  LayoutDashboard,
  Loader2,
  LogOut,
  MessageSquareText,
  Scissors,
  Settings,
  Store,
  Users,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { SidebarThemeToggle } from '@/components/layout/theme-toggle';
import { NotificationBell } from '@/components/layout/notification-bell';
import { useLogout } from '@/lib/queries/auth';
import { cn } from '@/lib/utils';
import { LogoMark } from '@/components/layout/logo-mark';

type NavItem = { href: string; label: string; icon: LucideIcon };

/** Only pages that exist. */
export const BARBER_NAV: readonly NavItem[] = [
  { href: '/barber', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/barber/calendar', label: 'Calendar', icon: CalendarDays },
  { href: '/barber/bookings', label: 'Bookings', icon: ClipboardList },
  { href: '/barber/reviews', label: 'Reviews', icon: MessageSquareText },
  { href: '/barber/shop', label: 'Shop profile', icon: Store },
  { href: '/barber/services', label: 'Services', icon: Scissors },
  { href: '/barber/staff', label: 'Staff', icon: Users },
  { href: '/barber/hours', label: 'Hours & time off', icon: Clock },
  { href: '/barber/settings', label: 'Settings', icon: Settings },
];

const STATUS_BADGE: Record<MyShop['status'], string> = {
  pending: 'bg-warning text-warning-foreground',
  approved: 'bg-success text-success-foreground',
  rejected: 'bg-destructive text-white',
  suspended: 'bg-destructive text-white',
};

const isActive = (pathname: string, href: string) =>
  href === '/barber' ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

/** Charcoal sidebar with brass active state. Below 1024 px the same content opens in a sheet. */
export function BarberSidebar({ shop }: { shop: MyShop }) {
  const pathname = usePathname();
  const router = useRouter();
  const logout = useLogout();
  const { setOpenMobile } = useSidebar();

  const onLogout = () => {
    logout.mutate(undefined, {
      onSuccess: () => {
        toast.success('You are logged out');
        router.replace('/');
        router.refresh();
      },
      onError: () => toast.error('Could not log out. Please try again.'),
    });
  };

  return (
    <Sidebar collapsible="offcanvas" aria-label="Barber dashboard">
      <SidebarHeader className="flex-row items-center justify-between gap-2 px-4 py-5">
        <Link
          href="/"
          className="flex cursor-pointer items-center gap-2.5 rounded-sm font-heading text-lg font-semibold tracking-tight whitespace-nowrap focus-visible:ring-[3px] focus-visible:ring-sidebar-ring focus-visible:outline-none"
        >
          <LogoMark size={36} />
          Barber Booking
        </Link>
        {/* Desktop only: on phones the bell sits in the mobile top bar instead. */}
        <div className="hidden lg:block">
          <NotificationBell triggerClassName="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" />
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <nav aria-label="Barber pages">
              <SidebarMenu className="gap-1">
                {BARBER_NAV.map(({ href, label, icon: Icon }) => {
                  const active = isActive(pathname, href);
                  return (
                    <SidebarMenuItem key={href}>
                      <SidebarMenuButton
                        asChild
                        isActive={active}
                        className={cn(
                          'h-11 cursor-pointer gap-3 px-3 text-[0.95rem] transition-colors duration-200',
                          active && 'text-sidebar-primary data-[active=true]:text-sidebar-primary',
                        )}
                      >
                        <Link
                          href={href}
                          aria-current={active ? 'page' : undefined}
                          onClick={() => setOpenMobile(false)}
                        >
                          <Icon aria-hidden="true" />
                          <span>{label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </nav>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="gap-3 border-t border-sidebar-border p-4">
        <div className="flex flex-col gap-1.5">
          <p className="truncate font-medium">{shop.name}</p>
          <Badge className={cn('w-fit', STATUS_BADGE[shop.status])}>
            {SHOP_STATUS_LABELS[shop.status]}
          </Badge>
        </div>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarThemeToggle>
              {({ label, icon, onToggle, disabled }) => (
                <SidebarMenuButton
                  type="button"
                  onClick={onToggle}
                  disabled={disabled}
                  className="h-11 cursor-pointer gap-3 px-3"
                >
                  {icon}
                  <span>{label}</span>
                </SidebarMenuButton>
              )}
            </SidebarThemeToggle>
          </SidebarMenuItem>
          <SidebarMenuItem>
            <SidebarMenuButton
              type="button"
              onClick={onLogout}
              disabled={logout.isPending}
              className="h-11 cursor-pointer gap-3 px-3"
            >
              {logout.isPending ? (
                <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
              ) : (
                <LogOut aria-hidden="true" />
              )}
              <span>Log out</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
