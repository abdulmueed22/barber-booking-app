import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SidebarProvider } from '@/components/ui/sidebar';
import { api } from '@/lib/api';
import { makeAuthUser } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { AdminSidebar, isActiveAdminPath } from './admin-sidebar';

const nav = vi.hoisted(() => ({ pathname: '/admin/shops' }));

vi.mock('next/navigation', () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, get: vi.fn(), post: vi.fn() } };
});

function mockApi(pending: number) {
  vi.mocked(api.get).mockImplementation((path: string) => {
    if (path.startsWith('/api/v1/admin/shops')) {
      return Promise.resolve({
        data: [],
        meta: {
          page: 1,
          limit: 1,
          total: pending,
          counts: { pending, approved: 3, rejected: 0, suspended: 1 },
        },
      });
    }
    return Promise.resolve({ user: makeAuthUser({ role: 'admin', name: 'Ayesha Admin' }) });
  });
}

const renderSidebar = () =>
  renderWithClient(
    <SidebarProvider>
      <AdminSidebar />
    </SidebarProvider>,
  );

describe('AdminSidebar', () => {
  it('marks the active item', async () => {
    nav.pathname = '/admin/users/abc';
    mockApi(0);
    renderSidebar();
    expect(screen.getByRole('link', { name: 'Users' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current');
    expect(await screen.findByText('Ayesha Admin')).toBeInTheDocument();
  });

  it('shows the pending badge', async () => {
    nav.pathname = '/admin';
    mockApi(4);
    renderSidebar();
    const shops = screen.getByRole('link', { name: /Shops/ });
    expect(await within(shops).findByText('4')).toBeInTheDocument();
    expect(within(shops).getByText('waiting for approval')).toBeInTheDocument();
  });

  it('dashboard is only active on /admin itself', () => {
    expect(isActiveAdminPath('/admin', '/admin')).toBe(true);
    expect(isActiveAdminPath('/admin/shops', '/admin')).toBe(false);
    expect(isActiveAdminPath('/admin/shops/1', '/admin/shops')).toBe(true);
  });
});
