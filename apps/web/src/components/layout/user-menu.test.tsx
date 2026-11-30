import type { AuthUser, UserRole } from '@barber/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { meQueryKey } from '@/lib/queries/auth';
import { renderWithClient } from '@/test/render';
import { initials, UserMenu } from './user-menu';

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('sonner', () => ({ toast }));
vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, post: vi.fn(), get: vi.fn() } };
});

const get = vi.mocked(api.get);
const post = vi.mocked(api.post);

function asUser(role: UserRole): AuthUser {
  return {
    id: 'u1',
    name: 'Sara Khan',
    email: 'sara@example.com',
    phone: null,
    role,
    avatarUrl: null,
    emailVerified: false,
    hasPassword: true,
    createdAt: '2026-11-17T00:00:00.000Z',
  };
}

async function openMenu() {
  const user = userEvent.setup();
  await user.click(await screen.findByRole('button', { name: 'Account menu for Sara Khan' }));
  await screen.findByRole('menu');
  return user;
}

describe('UserMenu', () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
    router.replace.mockReset();
  });

  it('shows a loading skeleton first', () => {
    get.mockReturnValue(new Promise(() => {}));
    renderWithClient(<UserMenu />);

    expect(screen.getByRole('status', { name: 'Loading account' })).toBeInTheDocument();
  });

  it('guest sees Log in and Sign up', async () => {
    get.mockRejectedValue(new ApiError(401, 'UNAUTHORIZED', 'Please log in'));
    renderWithClient(<UserMenu />);

    expect(await screen.findByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/register');
  });

  it('customer sees My bookings', async () => {
    get.mockResolvedValue({ user: asUser('customer') });
    renderWithClient(<UserMenu />);
    await openMenu();

    expect(screen.getByRole('menuitem', { name: 'My bookings' })).toHaveAttribute(
      'href',
      '/account/bookings',
    );
    expect(screen.getByRole('menuitem', { name: 'My reviews' })).toHaveAttribute(
      'href',
      '/account/reviews',
    );
    expect(screen.getByText('Customer')).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Admin panel' })).not.toBeInTheDocument();
  });

  it('barber sees Dashboard', async () => {
    get.mockResolvedValue({ user: asUser('barber') });
    renderWithClient(<UserMenu />);
    await openMenu();

    expect(screen.getByRole('menuitem', { name: 'Dashboard' })).toHaveAttribute('href', '/barber');
  });

  it('admin sees Admin panel', async () => {
    get.mockResolvedValue({ user: asUser('admin') });
    renderWithClient(<UserMenu />);
    await openMenu();

    expect(screen.getByRole('menuitem', { name: 'Admin panel' })).toHaveAttribute('href', '/admin');
  });

  it('Log out calls the API, clears the cache and goes home', async () => {
    get.mockResolvedValue({ user: asUser('customer') });
    post.mockResolvedValue(undefined);
    const { queryClient } = renderWithClient(<UserMenu />);
    const user = await openMenu();

    await user.click(screen.getByRole('menuitem', { name: 'Log out' }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
    expect(post).toHaveBeenCalledWith('/api/v1/auth/logout');
    expect(queryClient.getQueryData(meQueryKey)).toBeNull();
    expect(toast.success).toHaveBeenCalledWith('You are logged out');
  });

  it('initials uses the first two words', () => {
    expect(initials('Sara Khan')).toBe('SK');
    expect(initials('  ali  ')).toBe('A');
    expect(initials('Muhammad Ali Raza')).toBe('MA');
  });
});
