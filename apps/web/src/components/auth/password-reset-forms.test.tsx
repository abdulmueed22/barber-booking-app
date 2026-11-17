import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { renderWithClient } from '@/test/render';
import { ForgotPasswordForm } from './forgot-password-form';
import { ResetPasswordForm } from './reset-password-form';

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }));
const search = vi.hoisted(() => ({ params: new URLSearchParams() }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useSearchParams: () => search.params,
}));
vi.mock('sonner', () => ({ toast }));
vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, post: vi.fn(), get: vi.fn() } };
});

const post = vi.mocked(api.post);
const TOKEN = 'a'.repeat(43);

describe('ForgotPasswordForm', () => {
  beforeEach(() => {
    post.mockReset();
  });

  it('forgot form shows the success panel on 202', async () => {
    post.mockResolvedValue({
      message: 'If an account exists for this email, we sent a reset link.',
    });
    const user = userEvent.setup();
    renderWithClient(<ForgotPasswordForm />);

    await user.type(screen.getByLabelText('Email'), 'Ali@Example.com');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'If an account exists for this email, we sent a reset link.',
    );
    expect(post).toHaveBeenCalledWith('/api/v1/auth/forgot-password', { email: 'ali@example.com' });
    expect(screen.getByRole('link', { name: 'Back to log in' })).toHaveAttribute('href', '/login');
  });

  it('shows the rate-limit message on 429', async () => {
    post.mockRejectedValue(new ApiError(429, 'RATE_LIMITED', 'Too many'));
    const user = userEvent.setup();
    renderWithClient(<ForgotPasswordForm />);

    await user.type(screen.getByLabelText('Email'), 'ali@example.com');
    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many attempts');
  });

  it('validates the email before sending', async () => {
    const user = userEvent.setup();
    renderWithClient(<ForgotPasswordForm />);

    await user.click(screen.getByRole('button', { name: 'Send reset link' }));

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });
});

describe('ResetPasswordForm', () => {
  beforeEach(() => {
    post.mockReset();
    router.replace.mockReset();
    search.params = new URLSearchParams({ token: TOKEN });
  });

  async function fill(password: string, confirm = password) {
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('New password'), password);
    await user.type(screen.getByLabelText('Confirm password'), confirm);
    await user.click(screen.getByRole('button', { name: 'Set new password' }));
  }

  it('reset form shows an error when the token is missing', () => {
    search.params = new URLSearchParams();
    renderWithClient(<ResetPasswordForm />);

    expect(screen.getByRole('alert')).toHaveTextContent('This reset link is invalid.');
    expect(screen.getByRole('link', { name: 'Request a new link' })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
    expect(screen.queryByLabelText('New password')).not.toBeInTheDocument();
  });

  it('reset form checks that passwords match', async () => {
    renderWithClient(<ResetPasswordForm />);
    await fill('brandnew456', 'brandnew457');

    expect(await screen.findByText('Passwords do not match')).toBeInTheDocument();
    expect(post).not.toHaveBeenCalled();
  });

  it('sends the token and new password, then goes to /login', async () => {
    post.mockResolvedValue({ message: 'Password updated. Please log in.' });
    renderWithClient(<ResetPasswordForm />);
    await fill('brandnew456');

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login'));
    expect(post).toHaveBeenCalledWith('/api/v1/auth/reset-password', {
      token: TOKEN,
      password: 'brandnew456',
    });
    expect(toast.success).toHaveBeenCalledWith('Password updated. Please log in.');
  });

  it('reset form shows RESET_TOKEN_INVALID with a new-link action', async () => {
    post.mockRejectedValue(
      new ApiError(400, 'RESET_TOKEN_INVALID', 'This reset link is invalid or has expired'),
    );
    renderWithClient(<ResetPasswordForm />);
    await fill('brandnew456');

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('This reset link is invalid or has expired.');
    expect(screen.getByRole('link', { name: 'Request a new link' })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
  });
});
