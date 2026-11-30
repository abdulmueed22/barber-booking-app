import type { AuthUser } from '@barber/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { meQueryKey } from '@/lib/queries/auth';
import { renderWithClient } from '@/test/render';
import { ProfileForm } from './profile-form';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, patch: vi.fn() } };
});
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

const user: AuthUser = {
  id: 'u1',
  name: 'Ali Hassan',
  email: 'ali@example.com',
  phone: '03001234567',
  role: 'customer',
  avatarUrl: null,
  emailVerified: true,
  hasPassword: true,
  createdAt: '2026-11-01T10:00:00.000Z',
};
const patch = vi.mocked(api.patch);

describe('ProfileForm', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows field errors', async () => {
    renderWithClient(<ProfileForm user={user} />);
    const name = screen.getByLabelText('Full name');
    await userEvent.clear(name);
    await userEvent.type(name, 'A');
    const phone = screen.getByLabelText('Phone');
    await userEvent.clear(phone);
    await userEvent.type(phone, 'call me');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Enter a valid phone number')).toBeInTheDocument();
    expect(phone).toHaveAttribute('aria-invalid', 'true');
    expect(patch).not.toHaveBeenCalled();
  });

  it('saves, updates the session cache and toasts; empty phone is sent as null', async () => {
    patch.mockResolvedValue({ user: { ...user, name: 'Ali Raza', phone: null } });
    const { queryClient } = renderWithClient(<ProfileForm user={user} />);
    const name = screen.getByLabelText('Full name');
    await userEvent.clear(name);
    await userEvent.type(name, 'Ali Raza');
    await userEvent.clear(screen.getByLabelText('Phone'));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(patch).toHaveBeenCalledWith('/api/v1/auth/me', { name: 'Ali Raza', phone: null }),
    );
    expect(toast.success).toHaveBeenCalledWith('Profile saved');
    expect(queryClient.getQueryData(meQueryKey)).toMatchObject({ name: 'Ali Raza' });
  });

  it('puts a server validation error on its field', async () => {
    patch.mockRejectedValue(
      new ApiError(400, 'VALIDATION_ERROR', 'Invalid', {
        fieldErrors: { phone: ['Enter a valid phone number'] },
      }),
    );
    renderWithClient(<ProfileForm user={user} />);
    await userEvent.type(screen.getByLabelText('Full name'), 'x');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Enter a valid phone number')).toBeInTheDocument();
  });

  it('shows the email read-only', () => {
    renderWithClient(<ProfileForm user={user} />);
    expect(screen.getByLabelText('Email')).toHaveAttribute('readonly');
    expect(screen.getByText('Contact support to change your email.')).toBeInTheDocument();
  });
});
