import type { AuthUser } from '@barber/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { favouriteNavigation, FavouriteButton } from '@/components/shop/favourite-button';
import { ApiError, api } from '@/lib/api';
import { meQueryKey } from '@/lib/queries/auth';
import { favouriteKeys } from '@/lib/queries/favourites';
import { renderWithClient } from '@/test/render';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } };
});
const toastError = vi.hoisted(() => vi.fn());
vi.mock('sonner', () => ({ toast: { error: toastError } }));

const get = vi.mocked(api.get);
const post = vi.mocked(api.post);

const user = (role: AuthUser['role']): AuthUser =>
  ({ id: 'u1', name: 'Ali Hassan', email: 'a@example.com', role }) as AuthUser;

function renderButton(me: AuthUser | null, ids: string[] = []) {
  get.mockImplementation((path: string) => {
    if (path === '/api/v1/auth/me') {
      return me
        ? Promise.resolve({ user: me })
        : Promise.reject(new ApiError(401, 'UNAUTHORIZED', 'x'));
    }
    return Promise.resolve({ data: ids });
  });
  return renderWithClient(<FavouriteButton shopId="shop1" shopName="Fade Studio" />);
}

describe('FavouriteButton', () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
    toastError.mockReset();
  });

  it('guest is sent to login with next', async () => {
    const assign = vi.spyOn(favouriteNavigation, 'assign').mockImplementation(() => undefined);
    renderButton(null);
    const button = await screen.findByRole('button', { name: 'Save Fade Studio to favourites' });
    await waitFor(() => expect(button).toBeEnabled());
    await userEvent.click(button);
    expect(assign).toHaveBeenCalledWith('/login?next=%2F');
    expect(post).not.toHaveBeenCalled();
  });

  it('customer toggles with aria-pressed', async () => {
    post.mockResolvedValue(undefined);
    const { queryClient } = renderButton(user('customer'));
    const button = await screen.findByRole('button', { name: 'Save Fade Studio to favourites' });
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'false'));
    await userEvent.click(button);
    expect(post).toHaveBeenCalledWith('/api/v1/favourites/shop1');
    expect(
      await screen.findByRole('button', { name: 'Remove Fade Studio from favourites' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(queryClient.getQueryData(favouriteKeys.ids)).toEqual(['shop1']);
  });

  it('rolls back and toasts on error', async () => {
    post.mockRejectedValue(new ApiError(500, 'INTERNAL_ERROR', 'boom'));
    renderButton(user('customer'));
    const button = await screen.findByRole('button', { name: 'Save Fade Studio to favourites' });
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'false'));
    await userEvent.click(button);
    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith("Couldn't update favourites. Try again."),
    );
    expect(screen.getByRole('button', { name: 'Save Fade Studio to favourites' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('shows the limit message on 409', async () => {
    post.mockRejectedValue(new ApiError(409, 'FAVOURITE_LIMIT', 'You can save up to 200 shops'));
    renderButton(user('customer'));
    const button = await screen.findByRole('button', { name: 'Save Fade Studio to favourites' });
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'false'));
    await userEvent.click(button);
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('You can save up to 200 shops'));
  });

  it('not rendered for barber', async () => {
    const { container, queryClient } = renderButton(user('barber'));
    await waitFor(() => expect(queryClient.getQueryData(meQueryKey)).toBeTruthy());
    expect(container).toBeEmptyDOMElement();
  });

  it('disabled while loading keeps size', () => {
    get.mockImplementation(() => new Promise(() => undefined));
    renderWithClient(<FavouriteButton shopId="shop1" shopName="Fade Studio" />);
    const button = screen.getByRole('button', { name: 'Save Fade Studio to favourites' });
    expect(button).toBeDisabled();
    expect(button.className).toContain('size-11');
  });
});
