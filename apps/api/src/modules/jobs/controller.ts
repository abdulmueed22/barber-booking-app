import type { RequestHandler } from 'express';
import { AppError } from '../../lib/errors';
import type { ShopIndexer } from '../chat/shop-indexer';
import type { ReminderService } from './reminders-service';

export function createJobsController(
  chat: { indexer: ShopIndexer; chatEnabled: boolean },
  reminders: ReminderService,
) {
  const runReminders: RequestHandler = async (_req, res) => {
    res.status(200).json(await reminders.run());
  };
  /** Task 10.3: index due shops (max 100) and sweep chunks of shops that are not public. */
  const reindexShops: RequestHandler = async (_req, res) => {
    if (!chat.chatEnabled) {
      throw new AppError(503, 'CHAT_DISABLED', 'The chatbot is not configured on this server');
    }
    res.status(200).json(await chat.indexer.reindexDue());
  };
  return { runReminders, reindexShops };
}
