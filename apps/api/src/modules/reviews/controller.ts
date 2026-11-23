import type {
  CreateReviewBody,
  MyReviewsQuery,
  ReportReviewBody,
  UpdateReviewBody,
} from '@barber/shared';
import type { Request, RequestHandler } from 'express';
import type { ReportService } from './report-service';
import type { ReviewService } from './service';

const idOf = (req: Request) => (req.validated!.params as { id: string }).id;

export function createReviewController(service: ReviewService) {
  const create: RequestHandler = async (req, res) => {
    res
      .status(201)
      .json(await service.create(req.user!.id, idOf(req), req.body as CreateReviewBody));
  };
  const listMine: RequestHandler = async (req, res) => {
    res.json(await service.listMine(req.user!.id, req.validated!.query as MyReviewsQuery));
  };
  const update: RequestHandler = async (req, res) => {
    res.json(await service.update(req.user!.id, idOf(req), req.body as UpdateReviewBody));
  };
  return { create, listMine, update };
}

export function createReportController(service: ReportService) {
  const report: RequestHandler = async (req, res) => {
    res
      .status(201)
      .json(await service.report(req.user!.id, idOf(req), req.body as ReportReviewBody));
  };
  return { report };
}
