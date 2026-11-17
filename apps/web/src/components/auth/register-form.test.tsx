import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '@/lib/api';
import { renderWithClient } from '@/test/render';
import { RegisterForm } from './register-form';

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

function authUser(role: 'customer' | 'barber') {
  return {
    id: 'u1',
    name: 'Ali Raza',
    email: 'ali@example.com',
    phone: '03001234567',
    role,
    avatarUrl: null,
    emailVerified: false,
    createdAt: '2026-11-17T00:00:00.000Z',
  };
}

async function fillValid(user = userEvent.setup()) {
  await user.type(screen.getByLabelText('Full name'), 'Ali Raza');
  await user.type(screen.getByLabelText('Email'), 'ali@example.com');
  await user.type(screen.getByLabelText('Phone'), '0300 1234567');
  await user.type(screen.getByLabelText('Password'), 'secret123');
  return user;
}

const submit = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: /^Create (barber )?account$/ }));

describe('RegisterForm', () => {
  beforeEach(() => {
    router.replace.mockReset();
    post.mockReset();
    search.params = new URLSearchParams();
  });

  it('defaults to Customer', () => {
    renderWithClient(<RegisterForm />);

    expect(screen.getByRole('radio', { name: /Customer/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Barber/ })).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Create account' })).toBeInTheDocument();
  });

  it('preselects Barber from ?role=barber', () => {
    search.params = new URLSearchParams({ role: 'barber' });
    renderWithClient(<RegisterForm />);

    expect(screen.getByRole('radio', { name: /Barber/ })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Create barber account' })).toBeInTheDocument();
  });

  it('role cards are a radio group operable by keyboard', async () => {
    const user = userEvent.setup();
    renderWithClient(<RegisterForm />);
    expect(screen.getByRole('radiogroup', { name: 'Account type' })).toBeInTheDocument();

    await user.tab();
    expect(screen.getByRole('radio', { name: /Customer/ })).toHaveFocus();
    // Radix moves focus in a timeout and selects only while the arrow key is down, so hold it.
    await user.keyboard('{ArrowRight>}');
    await waitFor(() => expect(screen.getByRole('radio', { name: /Barber/ })).toBeChecked());
    await user.keyboard('{/ArrowRight}');
    expect(screen.getByRole('radio', { name: /Barber/ })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Create barber account' })).toBeInTheDocument();
  });

  it('sends the parsed body with the chosen role', async () => {
    post.mockResolvedValue({ user: authUser('customer') });
    renderWithClient(<RegisterForm />);
    await submit(await fillValid());

    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/api/v1/auth/register', {
        role: 'customer',
        name: 'Ali Raza',
        email: 'ali@example.com',
        phone: '03001234567',
        password: 'secret123',
      }),
    );
  });

  it('shows inline errors for an empty form', async () => {
    const user = userEvent.setup();
    renderWithClient(<RegisterForm />);
    await submit(user);

    expect(await screen.findByText('Enter at least 2 characters')).toBeInTheDocument();
    expect(screen.getByText('Enter a valid phone number')).toBeInTheDocument();
    expect(screen.getByLabelText('Full name')).toHaveFocus();
    expect(post).not.toHaveBeenCalled();
  });

  it('maps 409 EMAIL_TAKEN to the email field', async () => {
    post.mockRejectedValue(
      new ApiError(409, 'EMAIL_TAKEN', 'An account with this email already exists'),
    );
    renderWithClient(<RegisterForm />);
    await submit(await fillValid());

    expect(
      await screen.findByText(/An account with this email already exists/),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Log in instead' })).toHaveAttribute('href', '/login');
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
  });

  it('maps VALIDATION_ERROR fieldErrors to fields', async () => {
    post.mockRejectedValue(
      new ApiError(400, 'VALIDATION_ERROR', 'Invalid request', {
        formErrors: [],
        fieldErrors: { phone: ['Enter a valid phone number from the server'] },
      }),
    );
    renderWithClient(<RegisterForm />);
    await submit(await fillValid());

    expect(
      await screen.findByText('Enter a valid phone number from the server'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Something went wrong. Please try again.')).not.toBeInTheDocument();
  });

  it('barber lands on /barber after sign up', async () => {
    search.params = new URLSearchParams({ role: 'barber' });
    post.mockResolvedValue({ user: authUser('barber') });
    renderWithClient(<RegisterForm />);
    await submit(await fillValid());

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/barber'));
  });

  it('shows a form alert when the server is unreachable', async () => {
    post.mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server'));
    renderWithClient(<RegisterForm />);
    await submit(await fillValid());

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the server');
  });
});
