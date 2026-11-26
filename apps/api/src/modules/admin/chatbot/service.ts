import type {
  AdminChatLogDetail,
  AdminChatLogList,
  AdminChatLogQuery,
  AdminChatStats,
  AdminChatbotOverview,
  AdminKbDocument,
  AdminKbDocumentDetail,
  AdminKbList,
  AdminKbListQuery,
  KbUploadFields,
  UpdateKbDocumentBody,
} from '@barber/shared';
import path from 'node:path';
import type { Db, DbTx } from '../../../db/client';
import { AppError } from '../../../lib/errors';
import { kbHelpUrl, type KbIndexedDoc } from '../../chat/ingest-service';
import { loadText, type UploadedFile } from '../../chat/loaders';
import type { ChatRuntime } from '../../chat/runtime';
import { logAdminAction } from '../audit';
import * as repo from './repository';

const PREVIEW_CHARS = 2000;

const kbNotFound = () => new AppError(404, 'KB_NOT_FOUND', 'Document not found');
const kbBusy = () =>
  new AppError(
    409,
    'KB_BUSY',
    'A document is still being indexed. Wait until it finishes, then try again',
  );
const chatDisabled = () =>
  new AppError(503, 'CHAT_DISABLED', 'The chatbot has no AI key, so nothing can be indexed yet');

/** "faq-v2.pdf" → "faq-v2", trimmed to the title limits. */
function titleFromFilename(filename: string): string {
  const base = path.basename(filename, path.extname(filename)).trim() || 'Knowledge base';
  return (base.length < 3 ? `${base} document` : base).slice(0, 200);
}

/**
 * Admin knowledge base (task 10.4). Text is extracted and stored in `kb_documents.content` (no Cloudinary). The
 * knowledge base holds one active document: a new upload replaces the previous one once it has been indexed.
 */
export function createAdminChatbotService({
  db,
  chat,
  now = () => new Date(),
}: {
  db: Db;
  chat: ChatRuntime;
  now?: () => Date;
}) {
  const { llm, ingest, indexer } = chat;

  /** Runs inside the indexing transaction: the new document replaces every other one. */
  function replaceOthers(adminId: string) {
    return async (tx: DbTx, doc: KbIndexedDoc) => {
      const removed = await repo.deleteOtherKbDocuments(tx, doc.id);
      if (removed.length > 0) {
        await logAdminAction(tx, {
          adminId: doc.uploadedBy ?? adminId,
          action: 'kb.replace',
          targetType: 'kb_document',
          targetId: doc.id,
          label: doc.title,
          details: { replaced: removed },
        });
      }
    };
  }

  function queueIndex(adminId: string, id: string) {
    indexer.queue.enqueue(`kb:${id}`, () => ingest.indexKbDocument(id, replaceOthers(adminId)));
  }

  async function detail(id: string): Promise<AdminKbDocumentDetail> {
    const doc = await repo.findKb(db, id);
    if (!doc) throw kbNotFound();
    const { content, ...rest } = doc;
    return { ...rest, contentPreview: (content ?? '').slice(0, PREVIEW_CHARS) };
  }

  async function get(id: string): Promise<AdminKbDocument> {
    const { contentPreview: _preview, ...doc } = await detail(id);
    return doc;
  }

  async function list(q: AdminKbListQuery): Promise<AdminKbList> {
    const { rows, total } = await repo.listKb(db, q);
    return { data: rows, meta: { page: q.page, limit: q.limit, total } };
  }

  async function upload(
    adminId: string,
    file: UploadedFile,
    fields: KbUploadFields,
  ): Promise<AdminKbDocument> {
    // Type and empty-text errors answer at once, before anything is stored.
    const { text, mimeType } = await loadText(file);
    const title = fields.title ?? titleFromFilename(file.filename);
    const id = await db.transaction(async (tx) => {
      await repo.lockKbUploads(tx);
      // Without a model nothing indexes, so a waiting upload must not block the next one.
      if (llm.enabled && (await repo.hasActiveProcessing(tx))) throw kbBusy();
      const newId = await repo.insertKb(tx, {
        title,
        content: text,
        mimeType,
        showInHelp: fields.showInHelp,
        uploadedBy: adminId,
      });
      await logAdminAction(tx, {
        adminId,
        action: 'kb.upload',
        targetType: 'kb_document',
        targetId: newId,
        label: title,
        details: { mimeType },
      });
      return newId;
    });
    if (llm.enabled) queueIndex(adminId, id);
    return get(id);
  }

  async function reindex(adminId: string, id: string): Promise<AdminKbDocument> {
    if (!llm.enabled) throw chatDisabled();
    await db.transaction(async (tx) => {
      await repo.lockKbUploads(tx);
      const marked = await repo.markKbForReindex(tx, id);
      if (!marked) {
        if (!(await repo.findKb(tx, id))) throw kbNotFound();
        throw kbBusy();
      }
      await logAdminAction(tx, {
        adminId,
        action: 'kb.reindex',
        targetType: 'kb_document',
        targetId: id,
        label: marked.title,
      });
    });
    queueIndex(adminId, id);
    return get(id);
  }

  async function update(
    adminId: string,
    id: string,
    body: UpdateKbDocumentBody,
  ): Promise<AdminKbDocument> {
    await db.transaction(async (tx) => {
      const changed = await repo.updateKb(tx, id, body);
      if (!changed) throw kbNotFound();
      await repo.updateKbChunkMetadata(tx, id, {
        title: changed.title,
        url: kbHelpUrl(id, changed.showInHelp) ?? null,
      });
      await logAdminAction(tx, {
        adminId,
        action: 'kb.update',
        targetType: 'kb_document',
        targetId: id,
        label: changed.title,
        details: { ...body },
      });
    });
    return get(id);
  }

  async function remove(adminId: string, id: string): Promise<void> {
    await db.transaction(async (tx) => {
      const deleted = await repo.deleteKb(tx, id);
      if (!deleted) throw kbNotFound();
      await logAdminAction(tx, {
        adminId,
        action: 'kb.delete',
        targetType: 'kb_document',
        targetId: id,
        label: deleted.title,
      });
    });
  }

  async function reindexShops(adminId: string): Promise<{ queued: number }> {
    if (!llm.enabled) throw chatDisabled();
    const queued = await indexer.reindexAll();
    await db.transaction((tx) =>
      logAdminAction(tx, {
        adminId,
        action: 'chatbot.reindex_shops',
        targetType: 'kb_document',
        targetId: null,
        label: 'All shops',
        details: { queued },
      }),
    );
    return { queued };
  }

  async function overview(): Promise<AdminChatbotOverview> {
    const [kbDocuments, shopsIndexed] = await Promise.all([
      repo.kbStatusCounts(db),
      repo.countIndexedShops(db),
    ]);
    return { enabled: llm.enabled, available: llm.status().available, kbDocuments, shopsIndexed };
  }

  /** Overview + chat numbers of the last 7 or 30 days (task 10.8). */
  async function stats(days: 7 | 30): Promise<AdminChatStats> {
    const since = new Date(now().getTime() - days * 86_400_000);
    const [base, numbers] = await Promise.all([overview(), repo.chatStats(db, since)]);
    // The rate is over answers given; a question whose answer failed has no assistant row.
    return {
      ...base,
      days,
      ...numbers,
      unansweredRate: numbers.questions > 0 ? numbers.unanswered / numbers.questions : 0,
    };
  }

  async function logs(q: AdminChatLogQuery): Promise<AdminChatLogList> {
    const { rows, total } = await repo.listChatLogs(db, q);
    return { data: rows, meta: { page: q.page, limit: q.limit, total } };
  }

  async function log(id: string): Promise<AdminChatLogDetail> {
    const found = await repo.findChatLog(db, id);
    if (!found) throw new AppError(404, 'MESSAGE_NOT_FOUND', 'Message not found');
    return found;
  }

  return {
    list,
    detail,
    upload,
    reindex,
    update,
    remove,
    reindexShops,
    overview,
    stats,
    logs,
    log,
  };
}

export type AdminChatbotService = ReturnType<typeof createAdminChatbotService>;
