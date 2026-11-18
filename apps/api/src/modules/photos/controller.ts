import type { IdParams, ReorderBody, SavedImageBody } from '@barber/shared';
import type { RequestHandler } from 'express';
import type { BrandImage } from './repository';
import type { PhotoService } from './service';

/** Runs behind the barber guard, so `req.user` is set. */
export function createPhotoController(service: PhotoService) {
  const setBrand =
    (kind: BrandImage): RequestHandler =>
    async (req, res) => {
      const { publicId } = req.body as SavedImageBody;
      res.json(await service.setBrand(req.user!.id, kind, publicId));
    };
  const removeBrand =
    (kind: BrandImage): RequestHandler =>
    async (req, res) => {
      res.json(await service.removeBrand(req.user!.id, kind));
    };
  const addPhoto: RequestHandler = async (req, res) => {
    const { publicId } = req.body as SavedImageBody;
    res.status(201).json(await service.addPhoto(req.user!.id, publicId));
  };
  const deletePhoto: RequestHandler = async (req, res) => {
    const { id } = req.validated!.params as IdParams;
    await service.deletePhoto(req.user!.id, id);
    res.status(204).end();
  };
  const reorder: RequestHandler = async (req, res) => {
    const { ids } = req.body as ReorderBody;
    res.json({ data: await service.reorder(req.user!.id, ids) });
  };
  return { setBrand, removeBrand, addPhoto, deletePhoto, reorder };
}
