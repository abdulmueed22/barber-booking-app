import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { meQueryKey } from '@/lib/queries/auth';
import { renderWithClient } from '@/test/render';
import { LoginForm } from './login-form';

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }));
const search = vi.hoisted(() => ({ params: new URLSearchParams() }));

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  useSearchParams: () => search.params,
}));

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, post: vi.fn(), get: vi.fn() } };
});

const post = vi.mocked(api.post);

const customer = {
  id: 'u1',
  name: 'Ali Raza',
  email: 'ali@example.com',
  phone: '03001234567',
  role: 'customer' as const,
  avatarUrl: null,
  emailVerified: false,
  createdAt: '2026-11-17T00:00:00.000Z',
};

async function fillAndSubmit(email = 'ali@example.com', password = 'secret123') {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Email'), email);
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Log in' }));
  return user;
}

describe('LoginForm', () => {
  beforeEach(() => {
    router.replace.mockReset();
    router.refresh.mockReset();
    post.mockReset();
    search.params = new URLSearchParams();
  });

  it('shows inline errors on empty submit and focuses email', async () => {
    renderWithClient(<LoginForm />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Log in' }));

    expect(await screen.findByText('Enter a valid email address')).toBeInTheDocument();
    expect(screen.getByText('Enter your password')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(post).not.toHaveBeenCalled();
  });

  it('sends a lowercased trimmed email', async () => {
    post.mockResolvedValue({ user: customer });
    renderWithClient(<LoginForm />);
    await fillAndSubmit('  Ali@Example.COM ');

    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post).toHaveBeenCalledWith('/api/v1/auth/login', {
      email: 'ali@example.com',
      password: 'secret123',
    });
  });

  it('stores the user and goes to the role home after login', async () => {
    post.mockResolvedValue({ user: customer });
    const { queryClient } = renderWithClient(<LoginForm />);
    await fillAndSubmit();

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
    expect(router.refresh).toHaveBeenCalled();
    expect(queryClient.getQueryData(meQueryKey)).toEqual(customer);
  });

  it('shows the incorrect-credentials alert and focuses it on 401', async () => {
    post.mockRejectedValue(
      new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect'),
    );
    renderWithClient(<LoginForm />);
    await fillAndSubmit();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Email or password is incorrect');
    expect(alert).toHaveFocus();
    expect(screen.getByLabelText('Password')).toHaveValue('secret123');
  });

  it('shows the rate-limit message on 429', async () => {
    post.mockRejectedValue(new ApiError(429, 'RATE_LIMITED', 'Too many attempts'));
    renderWithClient(<LoginForm />);
    await fillAndSubmit();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many attempts. Try again in a minute.',
    );
  });

  it('shows the deactivated message on 403 ACCOUNT_DISABLED', async () => {
    post.mockRejectedValue(new ApiError(403, 'ACCOUNT_DISABLED', 'Deactivated'));
    renderWithClient(<LoginForm />);
    await fillAndSubmit();

    expect(await screen.findByRole('alert')).toHaveTextContent('This account has been deactivated');
  });

  it('disables the button while submitting', async () => {
    post.mockReturnValue(new Promise(() => {}));
    renderWithClient(<LoginForm />);
    await fillAndSubmit();

    const button = await screen.findByRole('button', { name: 'Logging in…' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
  });

  it('redirects to a safe next path', async () => {
    search.params = new URLSearchParams({ next: '/account/bookings' });
    post.mockResolvedValue({ user: customer });
    renderWithClient(<LoginForm />);
    await fillAndSubmit();

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/account/bookings'));
  });

  it('ignores an external next', async () => {
    search.params = new URLSearchParams({ next: '//evil.com' });
    post.mockResolvedValue({ user: customer });
    renderWithClient(<LoginForm />);
    await fillAndSubmit();

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute(
      'href',
      '/register',
    );
  });

  it('shows the google_admin message from the Google callback', () => {
    search.params = new URLSearchParams('error=google_admin');
    renderWithClient(<LoginForm />);
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Admin accounts sign in with email and password.',
    );
  });

  it('ignores an unknown error code', () => {
    search.params = new URLSearchParams('error=<script>');
    renderWithClient(<LoginForm />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
