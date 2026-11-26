import {
  kbUploadFieldsSchema,
  type AdminChatLogQuery,
  type AdminChatStatsQuery,
  type AdminKbListQuery,
  type UpdateKbDocumentBody,
} from '@barber/shared';
import type { Request, RequestHandler } from 'express';
import { AppError } from '../../../lib/errors';
import type { AdminChatbotService } from './service';

const idOf = (req: Request) => (req.validated!.params as { id: string }).id;

export function createAdminChatbotController(service: AdminChatbotService) {
  const list: RequestHandler = async (req, res) => {
    res.json(await service.list(req.validated!.query as AdminKbListQuery));
  };
  const detail: RequestHandler = async (req, res) => {
    res.json(await service.detail(idOf(req)));
  };
  const upload: RequestHandler = async (req, res) => {
    if (!req.file) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Choose a file to upload', {
        fieldErrors: { file: ['Choose a file to upload'] },
      });
    }
    // Multipart text fields; a ZodError becomes 400 VALIDATION_ERROR in the error handler.
    const fields = kbUploadFieldsSchema.parse(req.body ?? {});
    const doc = await service.upload(
      req.user!.id,
      { buffer: req.file.buffer, filename: req.file.originalname, mimeType: req.file.mimetype },
      fields,
    );
    res.status(202).json(doc);
  };
  const update: RequestHandler = async (req, res) => {
    res.json(await service.update(req.user!.id, idOf(req), req.body as UpdateKbDocumentBody));
  };
  const reindex: RequestHandler = async (req, res) => {
    res.status(202).json(await service.reindex(req.user!.id, idOf(req)));
  };
  const remove: RequestHandler = async (req, res) => {
    await service.remove(req.user!.id, idOf(req));
    res.status(204).end();
  };
  const reindexShops: RequestHandler = async (req, res) => {
    res.status(202).json(await service.reindexShops(req.user!.id));
  };
  const stats: RequestHandler = async (req, res) => {
    const { days } = req.validated!.query as AdminChatStatsQuery;
    res.json(await service.stats(days));
  };
  const logs: RequestHandler = async (req, res) => {
    res.json(await service.logs(req.validated!.query as AdminChatLogQuery));
  };
  const log: RequestHandler = async (req, res) => {
    res.json(await service.log(idOf(req)));
  };
  return { list, detail, upload, update, reindex, remove, reindexShops, stats, logs, log };
}
