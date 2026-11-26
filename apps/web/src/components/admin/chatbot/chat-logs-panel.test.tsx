import type { AdminChatLogDetail, AdminChatLogItem, AdminChatStats } from '@barber/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { renderWithClient } from '@/test/render';
import { ChatLogsPanel } from './chat-logs-panel';

const nav = vi.hoisted(() => ({ replace: vi.fn(), search: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: nav.replace, push: vi.fn() }),
  usePathname: () => '/admin/chatbot',
  useSearchParams: () => new URLSearchParams(nav.search),
}));
vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, get: vi.fn() } };
});

const log: AdminChatLogItem = {
  id: 'a1',
  createdAt: '2026-11-26T08:00:00.000Z',
  question: 'Do you offer home visits?',
  answer: "I don't know the answer to that yet.",
  isUnanswered: true,
  rating: -1,
  topScore: 0.57,
  latencyMs: 1200,
  model: null,
  user: null,
};
const stats: AdminChatStats = {
  enabled: true,
  available: true,
  kbDocuments: { indexed: 1, processing: 0, failed: 0 },
  shopsIndexed: 6,
  days: 7,
  questions: 40,
  unanswered: 6,
  unansweredRate: 0.15,
  thumbsUp: 9,
  thumbsDown: 2,
  medianLatencyMs: 2400,
};
const detail: AdminChatLogDetail = {
  ...log,
  sources: [
    { chunkId: 'c1', title: 'Barber Booking FAQ', url: '/help#doc-1', type: 'kb', deleted: false },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  nav.search = 'tab=logs';
  vi.mocked(api.get).mockImplementation((path: string) =>
    Promise.resolve(
      path.startsWith('/api/v1/admin/chatbot/stats')
        ? stats
        : path.startsWith('/api/v1/admin/chatbot/logs/a1')
          ? detail
          : { data: [log], meta: { page: 1, limit: 25, total: 1 } },
    ),
  );
});

describe('ChatLogsPanel', () => {
  it('shows the stat tiles and rows with status and rating labels', async () => {
    renderWithClient(<ChatLogsPanel />);
    expect(await screen.findByText('15%')).toBeInTheDocument();
    expect(screen.getByText('2.4 s')).toBeInTheDocument();
    const table = await screen.findByRole('table', { name: 'Chat logs' });
    expect(within(table).getByText('Unanswered')).toBeInTheDocument();
    expect(within(table).getByText('Not helpful')).toBeInTheDocument();
    expect(within(table).getByText('0.57')).toBeInTheDocument();
  });

  it('filter chips update the URL', async () => {
    renderWithClient(<ChatLogsPanel />);
    await userEvent.click(await screen.findByRole('button', { name: 'Unanswered' }));
    expect(nav.replace).toHaveBeenCalledWith('/admin/chatbot?tab=logs&filter=unanswered', {
      scroll: false,
    });
    expect(screen.getByRole('button', { name: 'All' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('asks the API for the filter in the URL', async () => {
    nav.search = 'tab=logs&filter=down&days=30';
    renderWithClient(<ChatLogsPanel />);
    await screen.findByRole('table', { name: 'Chat logs' });
    expect(api.get).toHaveBeenCalledWith('/api/v1/admin/chatbot/logs?filter=down&page=1');
    expect(api.get).toHaveBeenCalledWith('/api/v1/admin/chatbot/stats?days=30');
  });

  it('a row opens the detail sheet with its sources and a knowledge-base link', async () => {
    renderWithClient(<ChatLogsPanel />);
    const table = await screen.findByRole('table', { name: 'Chat logs' });
    await userEvent.click(within(table).getByRole('button', { name: 'Do you offer home visits?' }));
    const sheet = await screen.findByRole('dialog');
    expect(await within(sheet).findByRole('link', { name: 'Barber Booking FAQ' })).toHaveAttribute(
      'href',
      '/help#doc-1',
    );
    expect(within(sheet).getByText('Guest')).toBeInTheDocument();
    expect(within(sheet).getByRole('link', { name: 'Update knowledge base' })).toHaveAttribute(
      'href',
      '/admin/chatbot?tab=kb&upload=1',
    );
  });

  it('shows the empty state for the filter', async () => {
    nav.search = 'tab=logs&filter=up';
    vi.mocked(api.get).mockImplementation((path: string) =>
      Promise.resolve(
        path.startsWith('/api/v1/admin/chatbot/stats')
          ? stats
          : { data: [], meta: { page: 1, limit: 25, total: 0 } },
      ),
    );
    renderWithClient(<ChatLogsPanel />);
    expect(await screen.findByText('No thumbs up in this period')).toBeInTheDocument();
  });
});
