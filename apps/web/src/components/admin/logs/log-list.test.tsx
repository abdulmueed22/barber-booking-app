import type { AdminLogList } from '@barber/shared';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { renderWithClient } from '@/test/render';
import { detailSummary, LogList } from './log-list';

const nav = vi.hoisted(() => ({ search: '', replace: vi.fn() }));

vi.mock('next/navigation', () => ({
  usePathname: () => '/admin/logs',
  useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, get: vi.fn() } };
});

const logs: AdminLogList = {
  data: [
    {
      id: 'l1',
      action: 'shop.reject',
      actionLabel: 'Rejected shop',
      targetType: 'shop',
      targetId: 's1',
      label: 'Fade Studio',
      details: { reason: 'Add real photos', from: 'pending', to: 'rejected' },
      createdAt: '2026-11-24T10:00:00.000Z',
      admin: { id: 'a1', name: 'Ayesha Admin', email: 'ayesha@example.com' },
      targetHref: '/admin/shops/s1',
    },
  ],
  meta: { page: 1, limit: 25, total: 1 },
};

describe('LogList', () => {
  it('renders the action label and the target link', async () => {
    nav.search = 'action=shop.reject';
    vi.mocked(api.get).mockImplementation((path: string) =>
      Promise.resolve(path.startsWith('/api/v1/admin/logs') ? logs : { data: [], meta: {} }),
    );
    renderWithClient(<LogList />);
    const links = await screen.findAllByRole('link', { name: 'Fade Studio' });
    // The label shows as a badge in the row (the select also has an option with that text).
    expect(screen.getAllByText('Rejected shop').length).toBeGreaterThan(1);
    expect(links[0]).toHaveAttribute('href', '/admin/shops/s1');
    expect(api.get).toHaveBeenCalledWith('/api/v1/admin/logs?action=shop.reject&page=1');
  });

  it('summarises reason and status change', () => {
    expect(detailSummary({ reason: 'Spam', from: 'pending', to: 'approved' })).toBe(
      'Reason: Spam · pending → approved',
    );
    expect(detailSummary({})).toBe('');
  });
});
