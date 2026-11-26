import type { Logger } from 'pino';

/**
 * In-process background queue for chatbot indexing (tasks 10.3, 10.4). Concurrency 1, so the free-tier embedding
 * limits are never hit by parallel jobs, and a key that is already waiting is not queued twice. A barber's save or
 * an admin upload returns at once; the work runs after the response. Failures are logged with ids only.
 */
export function createJobQueue({ logger }: { logger: Pick<Logger, 'error'> }) {
  const waiting = new Map<string, () => Promise<unknown>>();
  let running: Promise<void> | null = null;

  async function run(): Promise<void> {
    while (waiting.size > 0) {
      const [key, job] = waiting.entries().next().value as [string, () => Promise<unknown>];
      waiting.delete(key);
      try {
        await job();
      } catch (error) {
        logger.error(
          { job: key, err: error instanceof Error ? error.name : typeof error },
          'chat_job_failed',
        );
      }
    }
  }

  function start() {
    running ??= new Promise<void>((resolve) => {
      setImmediate(() => {
        void run().finally(() => {
          running = null;
          resolve();
        });
      });
    });
  }

  return {
    /** Queues `job` under `key`. A newer job for a waiting key replaces the older one. */
    enqueue(key: string, job: () => Promise<unknown>): void {
      waiting.set(key, job);
      start();
    },
    /** Resolves when the queue is empty (shutdown, tests). Waits at most `timeoutMs`. */
    async drain(timeoutMs = 5000): Promise<void> {
      const deadline = Date.now() + timeoutMs;
      while ((running || waiting.size > 0) && Date.now() < deadline) {
        await Promise.race([
          running ?? Promise.resolve(),
          new Promise((r) => setTimeout(r, Math.max(0, deadline - Date.now()))),
        ]);
        if (!running && waiting.size > 0) start();
      }
    },
    size: () => waiting.size,
  };
}

export type JobQueue = ReturnType<typeof createJobQueue>;
