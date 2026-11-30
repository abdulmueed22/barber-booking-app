import type { AdminKbDocument } from '@barber/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { renderWithClient } from '@/test/render';
import { KbPanel } from './kb-panel';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn() }),
  usePathname: () => '/admin/chatbot',
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('@/lib/api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api')>();
  return { ...actual, api: { ...actual.api, get: vi.fn(), post: vi.fn(), postForm: vi.fn() } };
});
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const doc = (over: Partial<AdminKbDocument>): AdminKbDocument => ({
  id: 'd1',
  title: 'Barber Booking FAQ',
  mimeType: 'application/pdf',
  status: 'indexed',
  error: null,
  chunkCount: 12,
  showInHelp: true,
  uploadedBy: { id: 'a1', name: 'Admin' },
  createdAt: '2026-11-26T10:00:00.000Z',
  updatedAt: '2026-11-26T10:05:00.000Z',
  ...over,
});

function mockApi(docs: AdminKbDocument[], enabled = true) {
  vi.mocked(api.get).mockImplementation((path: string) =>
    Promise.resolve(
      path.startsWith('/api/v1/admin/chatbot/stats')
        ? {
            enabled,
            available: enabled,
            kbDocuments: { indexed: 1, processing: 0, failed: 0 },
            shopsIndexed: 6,
          }
        : { data: docs, meta: { page: 1, limit: 20, total: docs.length } },
    ),
  );
}

describe('KbPanel', () => {
  beforeEach(() => vi.clearAllMocks());

  it('renders status badges with labels and the current knowledge base', async () => {
    mockApi([
      doc({}),
      doc({ id: 'd2', title: 'New FAQ', status: 'processing', chunkCount: 0 }),
      doc({ id: 'd3', title: 'Broken', status: 'failed', error: 'No text found' }),
    ]);
    renderWithClient(<KbPanel />);
    const table = await screen.findByRole('table', { name: 'Knowledge base documents' });
    expect(within(table).getByText('Indexed')).toBeInTheDocument();
    expect(within(table).getByText('Indexing')).toBeInTheDocument();
    expect(within(table).getByText('Failed')).toBeInTheDocument();
    expect(within(table).getByText('No text found')).toBeInTheDocument();
    expect(screen.getByText('Current knowledge base')).toBeInTheDocument();
    expect(await screen.findByText('6 shops indexed')).toBeInTheDocument();
  });

  it('review fix: Delete is disabled while a document indexes; a re-index error shows on an indexed row', async () => {
    mockApi([
      doc({ id: 'd2', title: 'New FAQ', status: 'processing', chunkCount: 0 }),
      doc({ error: 'Could not reach the embedding service' }),
    ]);
    renderWithClient(<KbPanel />);
    // The table and the mobile cards both render it.
    expect(
      (await screen.findAllByText('Last re-index failed: Could not reach the embedding service'))
        .length,
    ).toBeGreaterThan(0);
    await userEvent.click(screen.getAllByRole('button', { name: 'Actions for New FAQ' })[0]!);
    expect(await screen.findByRole('menuitem', { name: /Delete/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('review fix: the current knowledge base comes from its own indexed query, not the table filter', async () => {
    vi.mocked(api.get).mockImplementation((path: string) =>
      Promise.resolve(
        path.startsWith('/api/v1/admin/chatbot/stats')
          ? {
              enabled: true,
              available: true,
              kbDocuments: { indexed: 1, processing: 0, failed: 1 },
              shopsIndexed: 6,
            }
          : path.includes('status=indexed')
            ? { data: [doc({ title: 'Live FAQ' })], meta: { page: 1, limit: 20, total: 1 } }
            : {
                data: [doc({ id: 'f1', title: 'Broken', status: 'failed' })],
                meta: { page: 1, limit: 20, total: 1 },
              },
      ),
    );
    renderWithClient(<KbPanel />);
    expect(await screen.findByText('Live FAQ')).toBeInTheDocument();
  });

  it('carry-over fix: the current knowledge base shows the live document while it re-indexes', async () => {
    vi.mocked(api.get).mockImplementation((path: string) =>
      Promise.resolve(
        path.startsWith('/api/v1/admin/chatbot/stats')
          ? {
              enabled: true,
              available: true,
              kbDocuments: { indexed: 0, processing: 1, failed: 0 },
              shopsIndexed: 6,
            }
          : path.includes('status=indexed')
            ? { data: [], meta: { page: 1, limit: 20, total: 0 } }
            : {
                data: [doc({ title: 'Re-indexing FAQ', status: 'processing', chunkCount: 9 })],
                meta: { page: 1, limit: 20, total: 1 },
              },
      ),
    );
    renderWithClient(<KbPanel />);
    expect((await screen.findAllByText('Re-indexing FAQ')).length).toBeGreaterThan(0);
    expect(screen.queryByText('None yet')).not.toBeInTheDocument();
  });

  it('shows the empty state', async () => {
    mockApi([]);
    renderWithClient(<KbPanel />);
    expect(await screen.findByText('No documents yet')).toBeInTheDocument();
  });

  it('warns when the chatbot has no AI key', async () => {
    mockApi([], false);
    renderWithClient(<KbPanel />);
    expect(await screen.findByText('The chatbot has no AI key')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Re-index all shops' })).toBeDisabled();
  });

  it('the upload dialog rejects a .docx before uploading and says it replaces the current file', async () => {
    mockApi([doc({})]);
    renderWithClient(<KbPanel />);
    await userEvent.click(await screen.findByRole('button', { name: 'Upload new file' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/replaces the current knowledge base/)).toBeInTheDocument();
    const input = within(dialog).getByLabelText('File');
    await userEvent.upload(input, new File(['x'], 'notes.docx'), { applyAccept: false });
    expect(
      await within(dialog).findByText('Choose a Markdown (.md), text (.txt) or PDF (.pdf) file'),
    ).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Upload' }));
    expect(api.postForm).not.toHaveBeenCalled();
  });

  it('uploads a picked file with a title from its name', async () => {
    mockApi([]);
    vi.mocked(api.postForm).mockResolvedValue(doc({ status: 'processing' }));
    renderWithClient(<KbPanel />);
    await userEvent.click(await screen.findByRole('button', { name: 'Upload new file' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.upload(within(dialog).getByLabelText('File'), new File(['Q: hi'], 'faq-v2.md'));
    expect(within(dialog).getByLabelText('Title')).toHaveValue('faq-v2');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Upload' }));
    expect(api.postForm).toHaveBeenCalledOnce();
    const [path, form] = vi.mocked(api.postForm).mock.calls[0]!;
    expect(path).toBe('/api/v1/admin/chatbot/kb');
    expect(form.get('title')).toBe('faq-v2');
    expect(form.get('showInHelp')).toBe('true');
  });
});
