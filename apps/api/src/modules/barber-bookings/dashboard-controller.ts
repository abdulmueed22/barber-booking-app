import type { RequestHandler } from 'express';
import type { BarberDashboardService } from './dashboard-service';

export function createBarberDashboardController(service: BarberDashboardService) {
  const get: RequestHandler = async (req, res) => {
    res.json(await service.dashboard(req.user!.id));
  };
  return { get };
}
