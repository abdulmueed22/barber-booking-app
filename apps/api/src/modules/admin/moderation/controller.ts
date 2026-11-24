import type {
  AdminPhotoListQuery,
  AdminReviewListQuery,
  ModeratePhotoBody,
  ModerateReviewBody,
} from '@barber/shared';
import type { Request, RequestHandler } from 'express';
import type { ModerationService } from './service';

const idOf = (req: Request) => (req.validated!.params as { id: string }).id;

export function createModerationController(service: ModerationService) {
  const listReviews: RequestHandler = async (req, res) => {
    res.json(await service.listReviews(req.validated!.query as AdminReviewListQuery));
  };
  const moderateReview: RequestHandler = async (req, res) => {
    res.json(await service.moderateReview(req.user!.id, idOf(req), req.body as ModerateReviewBody));
  };
  const listPhotos: RequestHandler = async (req, res) => {
    res.json(await service.listPhotos(req.validated!.query as AdminPhotoListQuery));
  };
  const moderatePhoto: RequestHandler = async (req, res) => {
    res.json(await service.moderatePhoto(req.user!.id, idOf(req), req.body as ModeratePhotoBody));
  };
  return { listReviews, moderateReview, listPhotos, moderatePhoto };
}
