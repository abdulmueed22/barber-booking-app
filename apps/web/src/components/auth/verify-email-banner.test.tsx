import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { makeAuthUser } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { VerifyEmailBanner } from './verify-email-banner';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn() } };
});
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

const get = vi.mocked(api.get);
const post = vi.mocked(api.post);
const RATE_MESSAGE = 'Too many verification emails. Try again in an hour.';

function meIs(user: ReturnType<typeof makeAuthUser> | null) {
  get.mockImplementation(() =>
    user
      ? Promise.resolve({ user })
      : Promise.reject(new ApiError(401, 'UNAUTHORIZED', 'No session')),
  );
}

describe('VerifyEmailBanner', () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
    toast.success.mockReset();
    toast.error.mockReset();
  });

  it('shows only when the user is unverified', async () => {
    meIs(makeAuthUser({ emailVerified: false }));
    renderWithClient(<VerifyEmailBanner />);

    const banner = await screen.findByRole('status');
    expect(banner).toHaveTextContent('Verify your email to book appointments.');
    expect(banner).toHaveTextContent('sara@example.com');
  });

  it('barbers are not told to verify in order to book appointments', async () => {
    meIs(makeAuthUser({ emailVerified: false, role: 'barber' }));
    renderWithClient(<VerifyEmailBanner />);

    const banner = await screen.findByRole('status');
    expect(banner).toHaveTextContent('Please verify your email address.');
    expect(banner).not.toHaveTextContent('book appointments');
  });

  it('hidden for verified users and guests', async () => {
    meIs(makeAuthUser({ emailVerified: true }));
    const verified = renderWithClient(<VerifyEmailBanner />);
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    verified.unmount();

    get.mockReset();
    meIs(null);
    renderWithClient(<VerifyEmailBanner />);
    await waitFor(() => expect(get).toHaveBeenCalled());
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('resends and shows Sent', async () => {
    meIs(makeAuthUser({ emailVerified: false }));
    post.mockResolvedValue({ message: 'ok' });
    renderWithClient(<VerifyEmailBanner />);

    await userEvent.click(await screen.findByRole('button', { name: 'Resend link' }));

    expect(post).toHaveBeenCalledWith('/api/v1/auth/resend-verification');
    expect(await screen.findByRole('button', { name: 'Sent' })).toBeDisabled();
    expect(toast.success).toHaveBeenCalled();
  });

  it('shows the rate-limit message on 429', async () => {
    meIs(makeAuthUser({ emailVerified: false }));
    post.mockRejectedValue(new ApiError(429, 'RATE_LIMITED', RATE_MESSAGE));
    renderWithClient(<VerifyEmailBanner />);

    await userEvent.click(await screen.findByRole('button', { name: 'Resend link' }));

    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(RATE_MESSAGE));
    expect(screen.getByRole('button', { name: 'Resend link' })).toBeEnabled();
  });
});
