import type { DbTx } from '../../../db/client';
import type { KbIndexedDoc } from '../../chat/ingest-service';
import { logAdminAction } from '../audit';
import { deleteOtherKbDocuments } from './repository';

/**
 * The knowledge base holds one active document (spec 10 §4, 10.4). Passed as `afterIndexed` to
 * `ingest.indexKbDocument`, so it runs in the same transaction as the new chunks: every other document and its
 * chunks are deleted, and one `kb.replace` row is written (by the uploader, else `fallbackAdminId`, else none —
 * a script run with no actor).
 */
export function replaceOtherKbDocuments(fallbackAdminId?: string) {
  return async (tx: DbTx, doc: KbIndexedDoc): Promise<void> => {
    const removed = await deleteOtherKbDocuments(tx, doc.id);
    const adminId = doc.uploadedBy ?? fallbackAdminId;
    if (removed.length > 0 && adminId) {
      await logAdminAction(tx, {
        adminId,
        action: 'kb.replace',
        targetType: 'kb_document',
        targetId: doc.id,
        label: doc.title,
        details: { replaced: removed },
      });
    }
  };
}
