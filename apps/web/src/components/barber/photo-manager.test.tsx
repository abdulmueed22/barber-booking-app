import type { MyShop, ShopPhoto } from '@barber/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { renderWithClient } from '@/test/render';
import { GalleryManager } from './photo-manager';

vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, put: vi.fn(), post: vi.fn(), delete: vi.fn() } };
});

const put = vi.mocked(api.put);

const photo = (i: number): ShopPhoto => ({
  id: `p${i}`,
  url: `https://res.cloudinary.com/demo/image/upload/p${i}.jpg`,
  sortOrder: i,
  isHidden: false,
});

function shopWith(count: number): MyShop {
  return {
    id: 'shop1',
    slug: 'royal-cuts',
    name: 'Royal Cuts',
    description: null,
    phone: '03001234567',
    address: null,
    city: null,
    area: null,
    lat: null,
    lng: null,
    logoUrl: null,
    coverUrl: null,
    status: 'pending',
    rejectReason: null,
    submittedAt: null,
    approvedAt: null,
    autoConfirm: false,
    minNoticeMin: 60,
    maxDaysAhead: 30,
    timezone: 'Asia/Karachi',
    avgRating: 0,
    reviewCount: 0,
    hours: [],
    photos: Array.from({ length: count }, (_, i) => photo(i)),
    counts: { activeServices: 0, activeStaff: 1 },
  };
}

describe('GalleryManager', () => {
  beforeEach(() => {
    put.mockReset();
  });

  it('hides uploader at 10 photos', () => {
    renderWithClient(<GalleryManager shop={shopWith(10)} />);
    expect(screen.getByText('10 of 10 photos')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Upload image/ })).not.toBeInTheDocument();
    expect(screen.getByText('Your gallery is full. Delete a photo to add another.')).toBeVisible();
  });

  it('shows uploader below the limit', () => {
    renderWithClient(<GalleryManager shop={shopWith(3)} />);
    expect(screen.getByRole('button', { name: /Upload image/ })).toBeInTheDocument();
  });

  it('move right reorders', async () => {
    put.mockResolvedValue({ data: [photo(1), photo(0), photo(2)] });
    renderWithClient(<GalleryManager shop={shopWith(3)} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Move photo 1 right' }));

    await waitFor(() =>
      expect(put).toHaveBeenCalledWith('/api/v1/barber/shop/photos/order', {
        ids: ['p1', 'p0', 'p2'],
      }),
    );
    expect(screen.getByRole('button', { name: 'Move photo 1 left' })).toBeDisabled();
  });
});
