import { exampleCronHandler, exampleHandler } from "./example";

export interface QueueDef {
  // [a-z0-9-]
  name: string;
  // localConcurrency: how many jobs of this queue one worker process runs at the same time.
  concurrency: number;
  handler: (data: never) => Promise<void>;
  // Cron expression (UTC). One job per occurrence, however many worker processes run.
  cron?: string;
  expireInSeconds?: number;
  retryLimit?: number;
}

// The default retry limit of pg-boss, used when a queue does not set one.
export const DEFAULT_RETRY_LIMIT = 2;

export const queues: QueueDef[] = [
  { name: "example", concurrency: 2, handler: exampleHandler, expireInSeconds: 60, retryLimit: 2 },
  {
    name: "example-cron",
    concurrency: 1,
    handler: exampleCronHandler,
    cron: process.env.EXAMPLE_CRON || "0 * * * *",
  },
];
