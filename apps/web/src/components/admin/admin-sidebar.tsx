'use client';

import {
  Bot,
  ClipboardList,
  History,
  LayoutDashboard,
  Loader2,
  LogOut,
  ShieldAlert,
  Store,
  Tags,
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
import { useAdminShopCounts } from '@/lib/queries/admin';
import { useLogout, useMe } from '@/lib/queries/auth';
import { cn } from '@/lib/utils';
import { LogoMark } from '@/components/layout/logo-mark';

type NavItem = { href: string; label: string; icon: LucideIcon };

/** Admin pages (task 9.1). The chatbot page joins in Phase 10. */
export const ADMIN_NAV: readonly NavItem[] = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/shops', label: 'Shops', icon: Store },
  { href: '/admin/users', label: 'Users', icon: Users },
  { href: '/admin/bookings', label: 'Bookings', icon: ClipboardList },
  { href: '/admin/reviews', label: 'Moderation', icon: ShieldAlert },
  { href: '/admin/categories', label: 'Categories & cities', icon: Tags },
  { href: '/admin/chatbot', label: 'Chatbot', icon: Bot },
  { href: '/admin/logs', label: 'Activity log', icon: History },
];

export const isActiveAdminPath = (pathname: string, href: string) =>
  href === '/admin' ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);

/** Charcoal sidebar with brass active state, like the barber area. Below 1024 px it opens in a sheet. */
export function AdminSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const logout = useLogout();
  const me = useMe();
  const counts = useAdminShopCounts();
  const pending = counts.data?.pending ?? 0;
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
    <Sidebar collapsible="offcanvas" aria-label="Admin panel">
      <SidebarHeader className="px-4 py-5">
        <Link
          href="/admin"
          className="flex cursor-pointer items-center gap-3 rounded-sm font-heading text-xl font-semibold tracking-tight focus-visible:ring-[3px] focus-visible:ring-sidebar-ring focus-visible:outline-none"
        >
          <LogoMark size={40} />
          <span>
            Barber Booking
            <span className="block font-sans text-xs font-medium tracking-wide text-sidebar-foreground/70 uppercase">
              Admin
            </span>
          </span>
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <nav aria-label="Admin pages">
              <SidebarMenu className="gap-1">
                {ADMIN_NAV.map(({ href, label, icon: Icon }) => {
                  const active = isActiveAdminPath(pathname, href);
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
                          <span className="flex-1">{label}</span>
                          {href === '/admin/shops' && pending > 0 ? (
                            <Badge className="bg-warning text-warning-foreground tabular-nums">
                              {pending}
                              <span className="sr-only"> waiting for approval</span>
                            </Badge>
                          ) : null}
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
        {me.data ? (
          <div className="flex min-w-0 flex-col">
            <p className="truncate font-medium">{me.data.name}</p>
            <p className="truncate text-sm text-sidebar-foreground/70">{me.data.email}</p>
          </div>
        ) : null}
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
