import type { RequestHandler } from 'express';
import type { ReminderService } from './reminders-service';

export function createJobsController(reminders: ReminderService) {
  const runReminders: RequestHandler = async (_req, res) => {
    res.status(200).json(await reminders.run());
  };
  return { runReminders };
}
