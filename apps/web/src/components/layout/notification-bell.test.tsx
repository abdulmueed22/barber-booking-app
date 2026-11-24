import type { Notification, NotificationList } from '@barber/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { makeAuthUser } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { NotificationBell } from './notification-bell';

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } };
});
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const get = vi.mocked(api.get);
const post = vi.mocked(api.post);
const patch = vi.mocked(api.patch);

function item(overrides: Partial<Notification> = {}): Notification {
  return {
    id: 'n1',
    type: 'booking_created',
    title: 'New booking',
    body: 'Sara · Haircut · 01 Dec 2026, 10:30 AM',
    link: '/barber/bookings',
    readAt: null,
    createdAt: new Date(Date.now() - 5 * 60_000).toISOString(),
    ...overrides,
  };
}

function list(data: Notification[], unreadCount: number): NotificationList {
  return { data, meta: { page: 1, limit: 10, total: data.length, unreadCount } };
}

function serve(options: { user?: boolean; notifications?: NotificationList | Error }) {
  get.mockImplementation((path: string) => {
    if (path === '/api/v1/auth/me') {
      return options.user === false
        ? Promise.reject(new ApiError(401, 'UNAUTHORIZED', 'No session'))
        : Promise.resolve({ user: makeAuthUser({ role: 'barber' }) });
    }
    if (path.startsWith('/api/v1/notifications')) {
      const value = options.notifications ?? list([], 0);
      return value instanceof Error ? Promise.reject(value) : Promise.resolve(value);
    }
    return Promise.reject(new ApiError(404, 'NOT_FOUND', 'Not found'));
  });
}

const bell = () => screen.findByRole('button', { name: /^Notifications/ });

describe('NotificationBell', () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
    patch.mockReset();
    push.mockReset();
  });

  it('hides the badge at 0', async () => {
    serve({ notifications: list([item({ readAt: new Date().toISOString() })], 0) });
    renderWithClient(<NotificationBell />);

    expect(await bell()).toHaveAccessibleName('Notifications');
    expect(screen.queryByTestId('notification-badge')).not.toBeInTheDocument();
  });

  it('shows 9+ above 9', async () => {
    serve({ notifications: list([item()], 12) });
    renderWithClient(<NotificationBell />);

    expect(await screen.findByTestId('notification-badge')).toHaveTextContent('9+');
  });

  it('accessible label includes count', async () => {
    serve({ notifications: list([item()], 3) });
    renderWithClient(<NotificationBell />);

    expect(
      await screen.findByRole('button', { name: 'Notifications, 3 unread' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('notification-badge')).toHaveTextContent('3');
  });

  it('empty state', async () => {
    serve({ notifications: list([], 0) });
    renderWithClient(<NotificationBell />);

    await userEvent.click(await bell());

    expect(await screen.findByText("You're all caught up")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mark all as read' })).toBeDisabled();
  });

  it('error state with retry', async () => {
    serve({ notifications: new ApiError(500, 'INTERNAL_ERROR', 'Boom') });
    renderWithClient(<NotificationBell />);

    await userEvent.click(await bell());
    expect(await screen.findByText("Couldn't load notifications")).toBeInTheDocument();

    serve({ notifications: list([item()], 1) });
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('New booking')).toBeInTheDocument();
  });

  it('clicking an item marks it read and navigates', async () => {
    serve({ notifications: list([item()], 1) });
    patch.mockImplementation(() => {
      const read = item({ readAt: new Date().toISOString() });
      serve({ notifications: list([read], 0) });
      return Promise.resolve(read);
    });
    renderWithClient(<NotificationBell />);

    await userEvent.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }));
    const panelItem = await screen.findByRole('button', { name: /New booking/ });
    expect(within(panelItem).getByText('Unread:')).toBeInTheDocument();
    await userEvent.click(panelItem);

    expect(patch).toHaveBeenCalledWith('/api/v1/notifications/n1/read');
    expect(push).toHaveBeenCalledWith('/barber/bookings');
    expect(await screen.findByRole('button', { name: 'Notifications' })).toBeInTheDocument();
  });

  it('an item without a link marks read but does not navigate', async () => {
    serve({ notifications: list([item({ link: null })], 1) });
    patch.mockResolvedValue(item({ link: null, readAt: new Date().toISOString() }));
    renderWithClient(<NotificationBell />);

    await userEvent.click(await bell());
    await userEvent.click(await screen.findByRole('button', { name: /New booking/ }));

    expect(patch).toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it('mark all as read clears the badge', async () => {
    serve({ notifications: list([item(), item({ id: 'n2', title: 'Second' })], 2) });
    post.mockImplementation(() => {
      serve({
        notifications: list(
          [
            item({ readAt: new Date().toISOString() }),
            item({ id: 'n2', title: 'Second', readAt: new Date().toISOString() }),
          ],
          0,
        ),
      });
      return Promise.resolve({ updated: 2 });
    });
    renderWithClient(<NotificationBell />);

    await userEvent.click(await screen.findByRole('button', { name: 'Notifications, 2 unread' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Mark all as read' }));

    expect(post).toHaveBeenCalledWith('/api/v1/notifications/read-all');
    await waitFor(() => expect(screen.queryByTestId('notification-badge')).not.toBeInTheDocument());
  });

  it('not rendered for guests, and never polls', async () => {
    serve({ user: false });
    renderWithClient(<NotificationBell />);

    await waitFor(() => expect(get).toHaveBeenCalledWith('/api/v1/auth/me'));
    expect(screen.queryByRole('button', { name: /Notifications/ })).not.toBeInTheDocument();
    expect(get.mock.calls.some(([path]) => String(path).startsWith('/api/v1/notifications'))).toBe(
      false,
    );
  });

  it('announces with context when the count goes up', async () => {
    serve({ notifications: list([item()], 1) });
    const { queryClient } = renderWithClient(<NotificationBell />);
    await screen.findByRole('button', { name: 'Notifications, 1 unread' });

    serve({ notifications: list([item(), item({ id: 'n2' })], 2) });
    await queryClient.refetchQueries({ queryKey: ['notifications', 'bell'] });

    await waitFor(() =>
      expect(screen.getByText('2 unread notifications')).toHaveAttribute('role', 'status'),
    );
  });
});
