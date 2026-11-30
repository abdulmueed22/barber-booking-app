# Phase 10 — RAG chatbot — Review

| Field | Value |
|---|---|
| Phase | 10 — RAG chatbot (M4) |
| Date | 2026-11-30 |
| Reviewer | `phase-reviewer` agent (separate context, read-only) |
| Base commit | `ce4be4a` |
| Head commit | `07515c2` (first review) · `a822ae7` (fixes) |
| First verdict | **CHANGES REQUIRED** |
| Final verdict | **PASS WITH NOTES** (re-review of `07515c2..a822ae7`) |

---

## Verdict: CHANGES REQUIRED

## Checks
| Check | Result |
|---|---|
| npm run lint | pass (eslint clean, Prettier clean) |
| npm run typecheck | pass (api, web, shared) |
| npm test | pass, run in parts. API unit: 32 files, 288 passed. Web: 89 files, 460 passed. Shared: 10 files, 88 passed. Phase 10 DB files (`ingest`, `shop-indexer`, `chat`, `admin/chatbot/kb`, `admin/chatbot/chat-logs`, `admin-audit-coverage`, `admin-roles`, with RUN_DB_TESTS=1): 7 files, 240 passed. The full DB project was not run, as asked (it takes about 50 minutes and the seed test wipes the dev data). |

## Task conformance
| Task | Status | Notes |
|---|---|---|
| 10.1 | met | Provider factory, fake, Groq fallback, breaker, error classification and dimension check are all in place. Provider packages are imported only in `lib/llm.ts`. Every test the spec lists exists. JSON-prompt rewrite is recorded (note 2). |
| 10.2 | met | Embeds before the transaction, then delete-then-insert. 400-chunk cap. Safe error text. Migration 0008 moved to 10.2 is recorded (note 1). |
| 10.3 | met | Indexer, queue, reindex job, sweep, status hooks. The barber-router hook replaces per-service `touchShop` and is recorded (note 4). |
| 10.4 | partly met | API, UI and tests are in place. The one-active-document guarantee can break: deleting a document while it indexes wipes the knowledge base (High finding). |
| 10.5 | met | SSE pipeline, retrieval joins, fallback, NO_ANSWER buffer, ratings with ownership via 404, 503 paths, logs without question text. Tests cover the spec list. |
| 10.6 | met (with notes) | Widget, error boundary, status banner, sessionStorage, keyboard paths. Several touch targets are below 44 px (Medium). The 360 px live check is left to the human (note 16). |
| 10.7 | met | `/help` with Suspense, `connection()`, `'use cache'`, accordion, hash opening, empty and error states. Q&A splitting is recorded (note 12). |
| 10.8 | met | Logs, filters, Karachi dates, escaped search, deleted sources, stats, 401/403 tests. |
| 10.9 | met | 30 questions (12 kb, 12 shop, 6 none). Scorer unit test exists. The script refuses `fake` and production and uses `persist: false`. Eval result is recorded (note 18). |

## Findings

### [High] Deleting a KB document while it is indexing deletes the live knowledge base
- **Where:** `apps/api/src/modules/admin/chatbot/service.ts:172-184` (`remove` has no busy guard), `apps/api/src/modules/chat/ingest-service.ts:101-115`, `apps/api/src/modules/chat/repository.ts:71-76` (`markKbIndexed` ignores the row count), `apps/api/src/modules/admin/chatbot/repository.ts:205-214`, `apps/web/src/components/admin/chatbot/kb-panel.tsx:137-143` (Delete is enabled on `processing` rows)
- **Problem:** The steps are:
  1. The admin uploads B. It is `processing` and its embeddings are being computed.
  2. The admin deletes B, for example to cancel it. B's row and chunks are removed.
  3. When embedding finishes, the indexing transaction still runs. `replaceSourceChunks` inserts chunks for the deleted id. `markKbIndexed` updates 0 rows and nothing checks that.
  4. `afterIndexed` then calls `deleteOtherKbDocuments(tx, B)`, which deletes the active document A and all its chunks. It also writes a `kb.replace` audit row for a document that no longer exists.

  The result is zero `kb_documents` rows plus orphan chunks that retrieval filters out. The bot loses its whole knowledge base. That breaks the spec 10.4 contract "The bot never has zero or two knowledge bases". The window is the embedding time: seconds, and longer with retries on a 400-chunk file.
- **Evidence:** `await markKbIndexed(tx, doc.id, chunkCount); if (afterIndexed) { await afterIndexed(tx, ...) }`. `markKbIndexed` is a plain `update ... where id = $1` with no `returning` and no check.
- **Fix:** In `indexKbDocument`, make `markKbIndexed` return the updated row (`WHERE id = $1 AND status = 'processing' RETURNING id`). If nothing comes back, throw inside the transaction so it rolls back: no orphan chunks and no replace. Also refuse `DELETE` on a non-stuck `processing` row (409 `KB_BUSY`) or disable Delete for those rows in the UI. Add a DB test that deletes during a slow fake embed and asserts the first document survives.

### [Medium] Re-indexing the active document takes the knowledge base offline, and keeps it offline if the re-index fails
- **Where:** `apps/api/src/modules/admin/chatbot/repository.ts:146-161` (sets `status='processing'`), `apps/api/src/modules/chat/retriever.ts:69` (`k.status = 'indexed'`), `apps/api/src/modules/chat/repository.ts:304` (`/help` filter)
- **Problem:** Re-index flips the only indexed document to `processing`, so retrieval and `/help` both drop it straight away. If embedding then fails (quota, which the breaker exists for), the row becomes `failed`. Its old chunks are still stored but never served, and `/help` is empty. This goes against the intent of the 10.2 acceptance ("nor zero chunks after a failed embed") and 10.4 ("previous document stays live").
- **Evidence:** `WHERE (c.source_type = 'kb' AND k.status = 'indexed')`, while `markKbForReindex` sets `status: 'processing'`.
- **Fix:** Pick one:
  - Serve KB chunks whenever the document row exists (chunks only exist after a successful index).
  - On failure, put a document that still has chunks (`chunk_count > 0`) back to `indexed` and store the error.

  Add a test for a failed re-index of the active document.

### [Medium] Chat widget touch targets are below 44 px
- **Where:** `apps/web/src/components/chat/chat-message.tsx:60` (source chips `min-h-9`), `:119` (Try again `h-9`), `:154` and `:165` (thumbs `size-9`), `apps/web/src/components/chat/chat-panel.tsx:116` (Check again `h-9`)
- **Problem:** CLAUDE.md §5 and spec 10.6 require touch targets of at least 44 px. These controls are 36 px, and they are the main mobile interactions of the widget.
- **Fix:** Use `size-11` / `min-h-11`, or add padding or a pseudo-element that enlarges the hit area while keeping the visual size.

### [Low] `chat:index` can leave more than one active KB document
- **Where:** `apps/api/src/scripts/chat-index.ts:22-28`
- **Problem:** The script indexes every `processing`/`failed` document without `replaceOthers`. Uploads made while the chatbot is disabled skip the `KB_BUSY` check (`service.ts:105`), so several can pile up. The script then makes all of them `indexed`, which breaks the one-document rule.
- **Fix:** Index only the newest waiting document with the same replace callback the admin service uses. Alternatively, keep only the newest waiting row when uploading while disabled.

### [Low] File layout differs from the spec and is not recorded
- **Where:** spec §4 10.4 and 10.6 file lists vs `apps/web/src/components/chat/` and `apps/web/src/components/admin/chatbot/`
- **Problem:** These spec files were folded into others: `chat-widget-mount.tsx`, `chat-launcher.tsx` and `chat-sources.tsx` into `chat-widget.tsx` and `chat-message.tsx`; `kb-table.tsx` and `kb-row-actions.tsx` into `kb-panel.tsx`. The spec's `use-chat.test.ts` and `chat-panel.test.tsx` became `chat-widget.test.tsx`, and there is no `modules/chat/schemas.ts`. Behaviour is covered, but *Implementation notes* do not mention any of this.
- **Fix:** Add one implementation note listing the merged files.

### [Low] `LLM_MODEL` "required when the provider's key is set" is not enforced in env
- **Where:** `apps/api/src/config/env.ts:122-145`
- **Problem:** Spec §3 says `LLM_MODEL` is required when the key is set. Today a missing model only logs `chatbot_disabled` at runtime. The non-fatal behaviour matches NFR-12, but it is an unrecorded deviation.
- **Fix:** Record it in the notes, or add a development-only refinement.

### [Low] "Current knowledge base" card follows the table filter
- **Where:** `apps/web/src/components/admin/chatbot/kb-panel.tsx:76`
- **Problem:** `current` is looked up in the filtered, paged list. With `?status=failed` the card says "None yet" even when an indexed document exists.
- **Fix:** Get the active document from the overview/stats endpoint, or from a separate unfiltered query.

## Good practices worth keeping
- Provider isolation is clean. Errors are classified and the breaker and fallback live only in `lib/llm.ts`, with logs that carry status and error name only. The "chatbot down, site up" path is proven by a test that hits `/health` and `/shops` after repeated failures.
- Retrieval joins chunks to `shops`, `users` and `kb_documents`, so a missed removal never serves a non-public shop. `indexed_at` takes the `updated_at` snapshot as Postgres text through raw SQL, which avoids both microsecond loss and the `$onUpdate` bump.
- KB uploads check type by extension and by content (`%PDF-` magic, strict UTF-8, no NUL bytes). Parallel uploads are serialised with an advisory lock, and a test proves one 202 and one 409.

---

## Fixes

Commit `a822ae7` `fix(chat): phase 10 review fixes`: every finding above was addressed (the High, both Mediums and
all four Lows; the two documentation Lows as spec notes 19 and 20). New tests: 3 API DB tests in
`kb.db.test.ts` (409 on delete while indexing, delete during embedding keeps the live document, failed re-index keeps
the document answering and on `/help`) and 2 web tests in `kb-panel.test.tsx`.

## Disputed findings

None.

## Re-review

## Verdict: PASS WITH NOTES

All seven findings from the first report are fixed. The fixes add two small Low issues and nothing blocking.

### Checks
| Check | Result |
|---|---|
| npm run lint | pass (eslint clean, Prettier clean) |
| npm run typecheck | pass (api, web, shared) |
| npm test | pass, run in parts. API unit: 32 files, 288 passed. Web: 89 files, 462 passed (2 more than last time, the new kb-panel tests). Shared: 10 files, 88 passed. DB files run one at a time with RUN_DB_TESTS=1: `admin/chatbot/kb.db.test.ts` 26 passed; `chat/ingest.db.test.ts` + `chat/chat.db.test.ts` 26 passed. The full DB project and `npm run eval` were not run, as asked. |

### Status of the first report's findings
| # | Finding | Status | How it was fixed |
|---|---|---|---|
| 1 | [High] Deleting a KB document while it is indexing deletes the live knowledge base | Resolved | `markKbIndexed` now returns whether a row was updated (`chat/repository.ts:72-79`). If not, `indexKbDocument` throws `KbDocumentGoneError` inside the transaction. That rolls back the new chunks and skips the replace, and the function returns `'missing'` (`ingest-service.ts:114-117, 126-129`). `remove` takes the upload advisory lock and refuses with 409 `KB_BUSY` when the document is being indexed and is not stuck (`admin/chatbot/service.ts:160-162`, `repository.ts:146-158`). The UI disables Delete on `processing` rows (`kb-panel.tsx:145`). New DB tests cover the 409 case and a delete during embedding where the live document survives with no `kb.replace` row. Both pass. |
| 2 | [Medium] Re-indexing the active document takes the knowledge base offline | Resolved | Retrieval now serves KB chunks for `indexed` or `processing` documents (`retriever.ts:69`). `/help` lists `indexed`/`processing` documents with `chunk_count > 0` (`chat/repository.ts:315-321`). `markKbFailed` sets a document that has chunks back to `indexed` and keeps the error; a document with no chunks becomes `failed` (`chat/repository.ts:85-94`). The UI shows "Last re-index failed: ..." on such rows. The DB test (old document stays on `/help` during and after a failed re-index, chunks kept) passes. |
| 3 | [Medium] Chat widget touch targets below 44 px | Resolved | Source chips are `min-h-11`; Try again, the thumbs buttons and Check again are `h-11` / `size-11` (`chat-message.tsx:60,119,154,165`, `chat-panel.tsx:116`). |
| 4 | [Low] `chat:index` can leave more than one active KB document | Resolved | The script now indexes only the newest `processing`/`failed` document, using the shared `replaceOtherKbDocuments()` step (`scripts/chat-index.ts:23-33`, new `admin/chatbot/replace.ts`). With no actor, no audit row is written. That is reasonable for a CLI and is recorded in the file comment. |
| 5 | [Low] File layout differs from the spec and is not recorded | Resolved | Spec implementation note 19 lists every merged file and where the schemas now live. |
| 6 | [Low] `LLM_MODEL` requirement not enforced in env | Resolved (recorded) | Spec note 20 records the non-fatal behaviour with its NFR-12 reason. |
| 7 | [Low] "Current knowledge base" card follows the table filter | Resolved | The card now has its own `useKbDocuments({ status: 'indexed', page: 1 })` query (`kb-panel.tsx:77-78`). It shares the `chatbotKeys.kb` prefix, so the existing invalidations refresh it. A test covers it. |

### Findings (new, introduced by the fixes)

#### [Low] The "Current knowledge base" card says "None yet" while the active document re-indexes
- **Where:** `apps/web/src/components/admin/chatbot/kb-panel.tsx:77-79, 173`
- **Problem:** The card only queries `status=indexed`. During a re-index the live document is `processing`, so the card shows "None yet" and `hasDocs` can be false. After fix 2, the bot keeps answering from that document the whole time, so the card now gives the admin wrong information for the length of the re-index. Uploads are blocked during processing (`KB_BUSY`), so `replacesCurrent` being wrong has no effect.
- **Fix:** Pick the current document as the newest `indexed` row, or failing that a `processing` row with `chunkCount > 0`. Or return it from the overview endpoint and label it "Re-indexing".

#### [Low] Stuck documents: the API allows Delete but the UI blocks it, and a very narrow race remains
- **Where:** `apps/web/src/components/admin/chatbot/kb-panel.tsx:145` vs `apps/api/src/modules/admin/chatbot/repository.ts:146-158, 205-214`
- **Problem 1:** The UI disables Delete for every `processing` row. The API allows deleting a row that has been stuck for more than 10 minutes. A stuck row can still be re-indexed from the UI, so this is not a dead end, only an inconsistency.
- **Problem 2:** The race needs a document stuck for more than 10 minutes whose late indexing transaction runs at the same moment as the delete:
  1. `deleteKb` deletes the chunks first, using a snapshot that cannot see the indexing transaction's uncommitted chunks.
  2. It then waits on the row lock held by the indexing transaction's update.
  3. After that transaction commits (which already ran `deleteOtherKbDocuments`), the delete removes the row and leaves its new chunks orphaned.

  The result is zero KB documents. Embedding happens before the transaction, so the window is milliseconds and needs a stuck row. It is very unlikely.
- **Fix (optional):** In `deleteKb`, delete the `kb_documents` row first (or `SELECT ... FOR UPDATE` it), then delete its chunks. Optionally match the UI to the API by checking `updatedAt` age.

### Good practices worth keeping
- The replace step now lives in one place (`admin/chatbot/replace.ts`), shared by the admin service and the CLI. It still runs inside the indexing transaction.
- Detecting the deleted row with `UPDATE ... RETURNING` and throwing inside the transaction is a clean way to roll back. It is proven by a DB test that deletes the row inside a fake `embedDocuments`.
- The failed re-index test uses a promise gate, so it checks `/help` both during and after the re-index instead of only at the end.
