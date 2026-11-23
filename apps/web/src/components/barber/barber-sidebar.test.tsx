import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SidebarProvider } from '@/components/ui/sidebar';
import { api } from '@/lib/api';
import { makeShop } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { BarberShell } from './barber-shell';
import { BarberSidebar } from './barber-sidebar';

const nav = vi.hoisted(() => ({ pathname: '/barber/services' }));
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));

vi.mock('next/navigation', () => ({
  usePathname: () => nav.pathname,
  useRouter: () => router,
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, get: vi.fn(), post: vi.fn() } };
});

const desktopWidth = window.innerWidth;

describe('BarberSidebar', () => {
  afterEach(() => {
    window.innerWidth = desktopWidth;
  });

  it('lists Calendar and Bookings right after Dashboard', () => {
    nav.pathname = '/barber/calendar';
    renderWithClient(
      <SidebarProvider>
        <BarberSidebar shop={makeShop()} />
      </SidebarProvider>,
    );
    const links = screen.getAllByRole('link').map((l) => l.textContent);
    expect(links.slice(1, 4)).toEqual(['Dashboard', 'Calendar', 'Bookings']);
    expect(screen.getByRole('link', { name: 'Calendar' })).toHaveAttribute('aria-current', 'page');
  });

  it('Reviews item comes after Bookings and is active on /barber/reviews', () => {
    nav.pathname = '/barber/reviews';
    renderWithClient(
      <SidebarProvider>
        <BarberSidebar shop={makeShop()} />
      </SidebarProvider>,
    );
    const links = screen.getAllByRole('link').map((l) => l.textContent);
    expect(links.slice(3, 5)).toEqual(['Bookings', 'Reviews']);
    expect(screen.getByRole('link', { name: 'Reviews' })).toHaveAttribute('aria-current', 'page');
  });

  it('marks active link with aria-current', () => {
    nav.pathname = '/barber/services';
    renderWithClient(
      <SidebarProvider>
        <BarberSidebar shop={makeShop()} />
      </SidebarProvider>,
    );
    expect(screen.getByRole('link', { name: 'Services' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Dashboard' })).not.toHaveAttribute('aria-current');
    expect(screen.getByText('Pending approval')).toBeInTheDocument();
  });

  it('opens sheet from menu button on mobile', async () => {
    window.innerWidth = 375;
    nav.pathname = '/barber';
    vi.mocked(api.get).mockResolvedValue(makeShop());
    renderWithClient(
      <BarberShell>
        <p>Page body</p>
      </BarberShell>,
    );

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Open menu' }));
    const sheet = await screen.findByRole('dialog', { name: 'Menu' });
    expect(sheet).toBeVisible();
    expect(screen.getByRole('link', { name: 'Hours & time off' })).toHaveAttribute(
      'href',
      '/barber/hours',
    );
  });
});
