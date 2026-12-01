'use client';

import { KB_DOCUMENT_STATUSES, type AdminKbDocument, type KbDocumentStatus } from '@barber/shared';
import {
  BookOpen,
  Bot,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  Store,
  Trash2,
  TriangleAlert,
  Upload,
} from 'lucide-react';
import { useState } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { adminDateTime, pageParam } from '@/lib/admin-format';
import {
  useChatbotOverview,
  useDeleteKb,
  useKbDocuments,
  useReindexKb,
  useReindexShops,
} from '@/lib/queries/admin-chatbot';
import { ConfirmActionDialog } from '../confirm-action-dialog';
import { DataTable, type DataColumn } from '../data-table';
import { DataTablePagination } from '../data-table-pagination';
import { useUrlState } from '../use-url-state';
import { KbEditDialog } from './kb-edit-dialog';
import { KbStatusBadge } from './kb-status-badge';
import { KbUploadDialog } from './kb-upload-dialog';

const TYPE_LABEL: Record<string, string> = {
  'text/markdown': 'Markdown',
  'text/plain': 'Text',
  'application/pdf': 'PDF',
};
const STATUS_LABEL: Record<KbDocumentStatus, string> = {
  processing: 'Indexing',
  indexed: 'Indexed',
  failed: 'Failed',
};

type Pending =
  | { kind: 'delete'; doc: AdminKbDocument }
  | { kind: 'reindex'; doc: AdminKbDocument }
  | { kind: 'shops' }
  | null;

/** The "Knowledge base" tab of `/admin/chatbot` (task 10.4). */
export function KbPanel({ openUpload = false }: { openUpload?: boolean }) {
  const url = useUrlState();
  const statusParam = url.get('status');
  const status = (KB_DOCUMENT_STATUSES as readonly string[]).includes(statusParam ?? '')
    ? (statusParam as KbDocumentStatus)
    : undefined;
  const page = pageParam(url.params.get('page'));
  const list = useKbDocuments({ status, page });
  const overview = useChatbotOverview();
  const reindex = useReindexKb();
  const remove = useDeleteKb();
  const reindexShops = useReindexShops();
  const [uploading, setUploading] = useState(openUpload);
  const [editing, setEditing] = useState<AdminKbDocument | null>(null);
  const [pending, setPending] = useState<Pending>(null);

  // The live document, whatever filter the table shows.
  // While the live document re-indexes it is `processing` but its old chunks still answer (Phase 10 review).
  const indexed = useKbDocuments({ status: 'indexed', page: 1 });
  const reindexing = useKbDocuments({ status: 'processing', page: 1 });
  const current = indexed.data?.data[0] ?? reindexing.data?.data.find((doc) => doc.chunkCount > 0);
  const hasDocs = (overview.data?.kbDocuments.indexed ?? 0) > 0 || !!current;

  const columns: DataColumn<AdminKbDocument>[] = [
    {
      key: 'title',
      header: 'Title',
      hideLabelOnMobile: true,
      cell: (d) => (
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-medium break-words">{d.title}</span>
          {d.error ? (
            <span className="text-xs text-destructive-text">
              {d.status === 'failed' ? d.error : `Last re-index failed: ${d.error}`}
            </span>
          ) : null}
        </div>
      ),
    },
    { key: 'type', header: 'Type', cell: (d) => TYPE_LABEL[d.mimeType ?? ''] ?? '—' },
    { key: 'status', header: 'Status', cell: (d) => <KbStatusBadge status={d.status} /> },
    {
      key: 'chunks',
      header: 'Chunks',
      className: 'tabular-nums',
      cell: (d) => d.chunkCount,
    },
    { key: 'help', header: 'On help page', cell: (d) => (d.showInHelp ? 'Yes' : 'No') },
    {
      key: 'updated',
      header: 'Updated',
      className: 'tabular-nums whitespace-nowrap',
      cell: (d) => adminDateTime(d.updatedAt),
    },
    {
      key: 'actions',
      header: 'Actions',
      hideLabelOnMobile: true,
      className: 'text-right',
      cell: (d) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11 cursor-pointer"
              aria-label={`Actions for ${d.title}`}
            >
              <MoreHorizontal aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              className="min-h-11 cursor-pointer"
              disabled={d.status === 'processing' || overview.data?.enabled === false}
              onSelect={() => setPending({ kind: 'reindex', doc: d })}
            >
              <RefreshCw aria-hidden="true" /> Re-index
            </DropdownMenuItem>
            <DropdownMenuItem className="min-h-11 cursor-pointer" onSelect={() => setEditing(d)}>
              <Pencil aria-hidden="true" /> Edit
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              className="min-h-11 cursor-pointer"
              // Deleting a document while it indexes is refused (409 KB_BUSY); wait for it to finish.
              disabled={d.status === 'processing'}
              onSelect={() => setPending({ kind: 'delete', doc: d })}
            >
              <Trash2 aria-hidden="true" /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5">
      {overview.data && !overview.data.enabled ? (
        <Alert className="border-warning">
          <TriangleAlert aria-hidden="true" className="text-warning-text" />
          <AlertTitle>The chatbot has no AI key</AlertTitle>
          <AlertDescription>
            Documents are saved and will be indexed when a key is set on the server.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3 rounded-xl border border-border bg-card p-4 shadow-sm">
          <BookOpen aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-brand" />
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="text-sm text-muted-foreground">Current knowledge base</span>
            {current ? (
              <>
                <span className="font-medium break-words">{current.title}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {current.chunkCount} chunks ·{' '}
                  {current.status === 'processing'
                    ? 're-indexing now'
                    : `indexed ${adminDateTime(current.updatedAt)}`}
                </span>
              </>
            ) : (
              <span className="font-medium">None yet</span>
            )}
            {overview.data ? (
              <span className="text-xs text-muted-foreground tabular-nums">
                {overview.data.shopsIndexed} shops indexed
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            className="h-11 cursor-pointer"
            disabled={overview.data?.enabled === false}
            onClick={() => setPending({ kind: 'shops' })}
          >
            <Store aria-hidden="true" />
            Re-index all shops
          </Button>
          <Button type="button" className="h-11 cursor-pointer" onClick={() => setUploading(true)}>
            <Upload aria-hidden="true" />
            Upload new file
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-1.5 sm:w-56">
        <Label htmlFor="kb-status">Status</Label>
        <NativeSelect
          id="kb-status"
          className="h-11 w-full"
          value={status ?? ''}
          onChange={(e) => url.set({ status: e.target.value })}
        >
          <NativeSelectOption value="">All</NativeSelectOption>
          {KB_DOCUMENT_STATUSES.map((s) => (
            <NativeSelectOption key={s} value={s}>
              {STATUS_LABEL[s]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>

      <DataTable
        label="Knowledge base documents"
        columns={columns}
        rows={list.data?.data}
        rowKey={(d) => d.id}
        isLoading={list.isPending}
        error={list.error}
        onRetry={() => void list.refetch()}
        empty={{
          icon: Bot,
          title: status ? 'No documents with this status' : 'No documents yet',
          hint: status
            ? undefined
            : 'Upload FAQs or policies so the chatbot can answer platform questions.',
        }}
      />
      {list.data ? (
        <DataTablePagination
          page={page}
          limit={list.data.meta.limit}
          total={list.data.meta.total}
          onPageChange={(p) => url.set({ page: p })}
        />
      ) : null}

      {uploading ? (
        <KbUploadDialog open onOpenChange={setUploading} replacesCurrent={hasDocs} />
      ) : null}
      {editing ? <KbEditDialog doc={editing} onOpenChange={() => setEditing(null)} /> : null}

      <ConfirmActionDialog
        open={pending?.kind === 'delete'}
        onOpenChange={(open) => !open && setPending(null)}
        title="Delete document?"
        description={
          pending?.kind === 'delete'
            ? `"${pending.doc.title}" and its chunks are removed. The chatbot stops answering from it.`
            : ''
        }
        confirmLabel="Delete"
        destructive
        successMessage="Document deleted"
        onConfirm={() =>
          pending?.kind === 'delete' ? remove.mutateAsync(pending.doc.id) : Promise.resolve()
        }
      />
      <ConfirmActionDialog
        open={pending?.kind === 'reindex'}
        onOpenChange={(open) => !open && setPending(null)}
        title="Re-index document?"
        description="The document is split and embedded again. Once it is indexed it becomes the knowledge base."
        confirmLabel="Re-index"
        successMessage="Indexing has started"
        onConfirm={() =>
          pending?.kind === 'reindex' ? reindex.mutateAsync(pending.doc.id) : Promise.resolve()
        }
      />
      <ConfirmActionDialog
        open={pending?.kind === 'shops'}
        onOpenChange={(open) => !open && setPending(null)}
        title="Re-index all shops?"
        description="Every public shop is embedded again in the background. This uses the AI quota, so run it only after big changes."
        confirmLabel="Re-index shops"
        successMessage="Shop indexing has started"
        onConfirm={() => reindexShops.mutateAsync()}
      />
    </div>
  );
}
