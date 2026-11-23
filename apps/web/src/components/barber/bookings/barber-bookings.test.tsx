import type { BarberBooking, Paginated } from '@barber/shared';
import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { makeBarberBooking, makeShop } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { BarberBookings } from './barber-bookings';

const nav = vi.hoisted(() => ({ search: '' }));
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock('next/navigation', () => ({
  usePathname: () => '/barber/bookings',
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn() } };
});
vi.mock('@/components/barber/barber-shell', () => ({
  useShop: () => makeShop({ status: 'approved' }),
}));
const get = vi.mocked(api.get);

const page = (data: BarberBooking[], total = data.length): Paginated<BarberBooking> => ({
  data,
  meta: { page: 1, limit: 20, total },
});
const ROWS = [
  makeBarberBooking({ id: 'b1' }),
  makeBarberBooking({
    id: 'b2',
    customer: null,
    isWalkIn: true,
    walkInName: 'Ahmed',
    status: 'confirmed',
    actions: ['cancel'],
  }),
];

let list: Paginated<BarberBooking>;
const desktopWidth = window.innerWidth;
beforeEach(() => {
  nav.search = '';
  window.innerWidth = 1280;
  list = page(ROWS, 42);
  get.mockImplementation((path: string) =>
    Promise.resolve(path.includes('/barber/staff') ? { data: [] } : list),
  );
});
afterEach(() => {
  window.innerWidth = desktopWidth;
  vi.useRealTimers();
});

const lastListCall = () =>
  get.mock.calls
    .map((c) => c[0])
    .filter((p) => p.startsWith('/api/v1/barber/bookings?'))
    .at(-1);

describe('BarberBookings', () => {
  it('renders a table at desktop width with a count', async () => {
    renderWithClient(<BarberBookings />);
    const table = await screen.findByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(screen.getByText('Showing 1–2 of 42 bookings')).toBeInTheDocument();
    expect(lastListCall()).toMatch(
      /^\/api\/v1\/barber\/bookings\?from=\d{4}-\d{2}-\d{2}&sort=starts_at/,
    );
  });

  it('renders cards below 768 px', async () => {
    window.innerWidth = 360;
    renderWithClient(<BarberBookings />);
    expect(await screen.findAllByRole('article')).toHaveLength(2);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('walk-in row shows the walk-in label', async () => {
    renderWithClient(<BarberBookings />);
    expect(await screen.findByText('Walk-in · Ahmed')).toBeInTheDocument();
  });

  it('row actions list only allowed actions', async () => {
    renderWithClient(<BarberBookings />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /Actions for Walk-in · Ahmed/ }));
    const menu = await screen.findByRole('menu');
    expect(
      within(menu)
        .getAllByRole('menuitem')
        .map((i) => i.textContent),
    ).toEqual(['View details', 'Cancel booking']);
  });

  it('search waits for 2 characters and debounces', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    renderWithClient(<BarberBookings />);
    const box = screen.getByRole('searchbox', { name: 'Search customer' });
    fireEvent.change(box, { target: { value: 'a' } });
    expect(screen.getByText('Type at least 2 characters to search.')).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(400));
    expect(router.replace).not.toHaveBeenCalled();
    fireEvent.change(box, { target: { value: 'al' } });
    await act(() => vi.advanceTimersByTimeAsync(200));
    expect(router.replace).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(150));
    expect(router.replace).toHaveBeenCalledWith('/barber/bookings?q=al', { scroll: false });
  });

  it('status chips update the URL and reset the page', async () => {
    nav.search = 'page=3';
    renderWithClient(<BarberBookings />);
    // Multi-select toggle items are pressed buttons; single-select presets are radios.
    await userEvent.click(await screen.findByRole('button', { name: 'Pending', pressed: false }));
    expect(router.replace).toHaveBeenCalledWith('/barber/bookings?status=pending', {
      scroll: false,
    });
  });

  it('empty state offers Clear filters', async () => {
    nav.search = 'status=no_show';
    list = page([], 0);
    renderWithClient(<BarberBookings />);
    expect(await screen.findByText('No bookings match these filters.')).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Clear filters' }).at(-1)!);
    expect(router.replace).toHaveBeenCalledWith('/barber/bookings', { scroll: false });
  });

  it('default empty state links to the shop page', async () => {
    list = page([], 0);
    renderWithClient(<BarberBookings />);
    expect(await screen.findByText('No upcoming bookings.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View your shop page' })).toBeInTheDocument();
  });
});
