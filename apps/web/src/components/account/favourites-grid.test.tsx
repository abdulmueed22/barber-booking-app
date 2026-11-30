import type { AuthUser } from '@barber/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FavouritesGrid } from '@/components/account/favourites-grid';
import { ApiError, api } from '@/lib/api';
import { makeCard } from '@/test/fixtures';
import { renderWithClient } from '@/test/render';

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } };
});
const toast = vi.hoisted(() => Object.assign(vi.fn(), { error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

const get = vi.mocked(api.get);
const del = vi.mocked(api.delete);
const post = vi.mocked(api.post);
const customer = { id: 'u1', name: 'Ali', email: 'a@example.com', role: 'customer' } as AuthUser;

let saved = [makeCard({ id: 's1', slug: 's1', name: 'Fade Studio' })];
let failList = false;

describe('FavouritesGrid', () => {
  beforeEach(() => {
    saved = [makeCard({ id: 's1', slug: 's1', name: 'Fade Studio' })];
    failList = false;
    get.mockReset();
    del.mockReset();
    post.mockReset();
    toast.mockReset();
    get.mockImplementation((path: string) => {
      if (path === '/api/v1/auth/me') return Promise.resolve({ user: customer });
      if (path === '/api/v1/favourites/ids')
        return Promise.resolve({ data: saved.map((s) => s.id) });
      if (failList) return Promise.reject(new ApiError(500, 'INTERNAL_ERROR', 'down'));
      return Promise.resolve({ data: saved, meta: { page: 1, limit: 12, total: saved.length } });
    });
  });

  it('renders saved shops', async () => {
    renderWithClient(<FavouritesGrid />);
    expect(await screen.findByRole('link', { name: 'Fade Studio' })).toHaveAttribute(
      'href',
      '/shops/s1',
    );
  });

  it('empty state links to shops', async () => {
    saved = [];
    renderWithClient(<FavouritesGrid />);
    expect(await screen.findByText('No favourites yet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Find a barber' })).toHaveAttribute('href', '/shops');
  });

  it('remove then undo', async () => {
    del.mockImplementation(() => {
      saved = [];
      return Promise.resolve(undefined);
    });
    post.mockResolvedValue(undefined);
    renderWithClient(<FavouritesGrid />);
    const heart = await screen.findByRole('button', { name: 'Remove Fade Studio from favourites' });
    await userEvent.click(heart);
    expect(del).toHaveBeenCalledWith('/api/v1/favourites/s1');
    expect(await screen.findByText('No favourites yet')).toBeInTheDocument();
    await waitFor(() => expect(toast).toHaveBeenCalled());
    const options = toast.mock.calls[0]![1] as { action: { label: string; onClick: () => void } };
    expect(options.action.label).toBe('Undo');
    options.action.onClick();
    await waitFor(() => expect(post).toHaveBeenCalledWith('/api/v1/favourites/s1'));
  });

  it('an emptied later page links back to page 1', async () => {
    get.mockImplementation((path: string) => {
      if (path === '/api/v1/auth/me') return Promise.resolve({ user: customer });
      if (path === '/api/v1/favourites/ids') return Promise.resolve({ data: ['s1'] });
      return Promise.resolve({ data: [], meta: { page: 2, limit: 12, total: 12 } });
    });
    renderWithClient(<FavouritesGrid />);
    expect(await screen.findByText('This page is empty')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to page 1' })).toHaveAttribute(
      'href',
      '/account/favourites',
    );
  });

  it('error state retries', async () => {
    failList = true;
    renderWithClient(<FavouritesGrid />);
    const retry = await screen.findByRole('button', { name: 'Try again' });
    failList = false;
    await userEvent.click(retry);
    expect(await screen.findByRole('link', { name: 'Fade Studio' })).toBeInTheDocument();
  });
});
