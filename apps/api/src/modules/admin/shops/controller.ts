import type { AdminShopListQuery, ShopReasonBody } from '@barber/shared';
import type { Request, RequestHandler } from 'express';
import type { AdminShopService } from './service';
import type { ShopAction } from './shop-status-rules';

const idOf = (req: Request) => (req.validated!.params as { id: string }).id;

export function createAdminShopController(service: AdminShopService) {
  const list: RequestHandler = async (req, res) => {
    res.json(await service.list(req.validated!.query as AdminShopListQuery));
  };
  const detail: RequestHandler = async (req, res) => {
    res.json(await service.detail(idOf(req)));
  };
  const act =
    (action: ShopAction): RequestHandler =>
    async (req, res) => {
      const reason =
        action === 'reject' || action === 'suspend'
          ? (req.body as ShopReasonBody).reason
          : undefined;
      res.json(await service.act(req.user!.id, idOf(req), action, reason));
    };
  return { list, detail, act };
}
