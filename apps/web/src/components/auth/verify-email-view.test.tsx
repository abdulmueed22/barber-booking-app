import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { makeAuthUser } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';
import { VerifyEmailView } from './verify-email-view';

const search = vi.hoisted(() => ({ value: new URLSearchParams('token=abc') }));
vi.mock('next/navigation', () => ({ useSearchParams: () => search.value }));
vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn() } };
});
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const get = vi.mocked(api.get);
const post = vi.mocked(api.post);

function meIs(user: ReturnType<typeof makeAuthUser> | null) {
  get.mockImplementation((path: string) => {
    if (path === '/api/v1/auth/me') {
      return user
        ? Promise.resolve({ user })
        : Promise.reject(new ApiError(401, 'UNAUTHORIZED', 'No session'));
    }
    return Promise.reject(new ApiError(404, 'NOT_FOUND', 'Not found'));
  });
}

describe('VerifyEmailView', () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
    search.value = new URLSearchParams('token=abc');
  });

  it('posts the token once and shows success', async () => {
    meIs(null);
    post.mockResolvedValue({ message: 'Email verified' });
    renderWithClient(<VerifyEmailView />);

    expect(screen.getByText('Verifying your email…')).toBeInTheDocument();
    expect(await screen.findByText('Email verified')).toBeInTheDocument();
    expect(post).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith('/api/v1/auth/verify-email', { token: 'abc' });
    expect(screen.getByRole('link', { name: 'Find a barber' })).toHaveAttribute('href', '/shops');
  });

  it('invalid link for a guest offers log in', async () => {
    meIs(null);
    post.mockRejectedValue(new ApiError(400, 'VERIFY_TOKEN_INVALID', 'Invalid'));
    renderWithClient(<VerifyEmailView />);

    expect(await screen.findByText('This link is invalid or has expired')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Log in to get a new link' })).toBeInTheDocument();
  });

  it('invalid link for an unverified user offers a new link', async () => {
    meIs(makeAuthUser({ emailVerified: false }));
    post.mockImplementation((path: string) =>
      path === '/api/v1/auth/verify-email'
        ? Promise.reject(new ApiError(400, 'VERIFY_TOKEN_INVALID', 'Invalid'))
        : Promise.resolve({ message: 'Sent' }),
    );
    renderWithClient(<VerifyEmailView />);

    const button = await screen.findByRole('button', { name: 'Send a new link' });
    await userEvent.click(button);
    await waitFor(() => expect(post).toHaveBeenCalledWith('/api/v1/auth/resend-verification'));
    expect(await screen.findByRole('button', { name: 'Sent. Check your inbox' })).toBeDisabled();
  });

  it('already verified: a used link still shows success', async () => {
    meIs(makeAuthUser({ emailVerified: true, role: 'barber' }));
    post.mockRejectedValue(new ApiError(400, 'VERIFY_TOKEN_INVALID', 'Invalid'));
    renderWithClient(<VerifyEmailView />);

    expect(await screen.findByText('Email verified')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to dashboard' })).toHaveAttribute(
      'href',
      '/barber',
    );
  });

  it('no token shows the invalid state without a request', async () => {
    meIs(null);
    search.value = new URLSearchParams('');
    renderWithClient(<VerifyEmailView />);

    expect(await screen.findByText('This link is invalid or has expired')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });
});
