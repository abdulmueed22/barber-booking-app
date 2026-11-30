import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { renderWithClient } from '@/test/render';
import ForbiddenPage from './page';

const router = vi.hoisted(() => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, post: vi.fn(), get: vi.fn() } };
});

const post = vi.mocked(api.post);

describe('/403 page', () => {
  beforeEach(() => {
    router.replace.mockReset();
    post.mockReset();
  });

  it('403 page shows both actions', () => {
    renderWithClient(<ForbiddenPage />);

    expect(
      screen.getByRole('heading', { level: 1, name: "You don't have access to this page" }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to home page' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('button', { name: 'Switch account' })).toBeInTheDocument();
  });

  it('switch account logs out then goes to /login', async () => {
    post.mockResolvedValue(undefined);
    renderWithClient(<ForbiddenPage />);

    await userEvent.setup().click(screen.getByRole('button', { name: 'Switch account' }));

    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/login'));
    expect(post).toHaveBeenCalledWith('/api/v1/auth/logout');
  });

  it('offers the signed-in user their own area', async () => {
    vi.mocked(api.get).mockResolvedValue({
      user: { id: 'b1', name: 'Usman', email: 'b@example.com', role: 'barber', avatarUrl: null },
    });
    renderWithClient(<ForbiddenPage />);
    expect(await screen.findByRole('link', { name: 'Go to my dashboard' })).toHaveAttribute(
      'href',
      '/barber',
    );
  });
});
