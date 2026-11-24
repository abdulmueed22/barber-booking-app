import type { AdminPhotoItem } from '@barber/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { renderWithClient } from '@/test/render';
import { PhotoModerationGrid } from './photo-moderation-grid';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, patch: vi.fn() } };
});
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const photo = (id: string, isHidden: boolean): AdminPhotoItem => ({
  id,
  url: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
  isHidden,
  createdAt: '2026-11-20T00:00:00.000Z',
  shop: { id: 's1', name: 'Fade Studio', slug: 'fade-studio', status: 'approved' },
});

describe('PhotoModerationGrid', () => {
  it('hidden photo has a text label, not colour alone', () => {
    renderWithClient(
      <PhotoModerationGrid
        photos={[photo('p1', true), photo('p2', false)]}
        isLoading={false}
        empty=""
      />,
    );
    const items = screen.getAllByRole('listitem');
    expect(within(items[0]!).getByText('Hidden')).toBeInTheDocument();
    expect(within(items[1]!).queryByText('Hidden')).not.toBeInTheDocument();
    expect(screen.getAllByAltText('Gallery photo of Fade Studio')).toHaveLength(2);
  });

  it('hide calls the API', async () => {
    vi.mocked(api.patch).mockResolvedValue(photo('p2', true));
    renderWithClient(
      <PhotoModerationGrid photos={[photo('p2', false)]} isLoading={false} empty="" />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Hide photo of Fade Studio' }));
    expect(api.patch).toHaveBeenCalledWith('/api/v1/admin/photos/p2', { action: 'hide' });
  });

  it('shows the empty message', () => {
    renderWithClient(
      <PhotoModerationGrid photos={[]} isLoading={false} empty="No photos uploaded yet" />,
    );
    expect(screen.getByText('No photos uploaded yet')).toBeInTheDocument();
  });
});
