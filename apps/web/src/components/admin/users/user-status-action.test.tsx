import type { AdminUserDetail } from '@barber/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { makeAuthUser } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { UserStatusAction } from './user-status-action';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, get: vi.fn(), patch: vi.fn() } };
});
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const user: AdminUserDetail = {
  id: 'user-9',
  name: 'Omar Customer',
  email: 'omar@example.com',
  phone: null,
  role: 'customer',
  isActive: true,
  emailVerified: true,
  createdAt: '2026-11-01T00:00:00.000Z',
  lastLoginAt: null,
  shop: null,
  stats: { bookingsTotal: 4, bookingsUpcoming: 2, reviews: 1, shopBookingsUpcoming: 0 },
  history: [],
};

function signedInAs(id: string) {
  vi.mocked(api.get).mockResolvedValue({ user: makeAuthUser({ id, role: 'admin' }) });
}

describe('UserStatusAction', () => {
  it('requires a reason, then deactivates', async () => {
    signedInAs('admin-1');
    vi.mocked(api.patch).mockResolvedValue({ ...user, isActive: false });
    renderWithClient(<UserStatusAction user={user} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Deactivate account' }));
    expect(screen.getByText(/2 upcoming bookings stay active/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Deactivate' }));
    expect(api.patch).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText('Reason'), 'Fake bookings');
    await userEvent.click(screen.getByRole('button', { name: 'Deactivate' }));
    expect(api.patch).toHaveBeenCalledWith('/api/v1/admin/users/user-9', {
      isActive: false,
      reason: 'Fake bookings',
    });
  });

  it('hidden for own account', async () => {
    signedInAs('user-9');
    renderWithClient(<UserStatusAction user={user} />);
    expect(await screen.findByText('You cannot deactivate your own account.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('reactivates without a reason', async () => {
    signedInAs('admin-1');
    vi.mocked(api.patch).mockResolvedValue(user);
    renderWithClient(<UserStatusAction user={{ ...user, isActive: false }} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Reactivate account' }));
    await userEvent.click(screen.getByRole('button', { name: 'Reactivate' }));
    expect(api.patch).toHaveBeenCalledWith('/api/v1/admin/users/user-9', { isActive: true });
  });
});
