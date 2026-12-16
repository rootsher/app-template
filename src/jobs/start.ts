import type { PgBoss } from "pg-boss";
import { jobLogLine, jobStatusAfterFailure } from "./log";
import { DEFAULT_RETRY_LIMIT, queues as defaultQueues, type QueueDef } from "./index";

// Creates the queues, starts the workers of this process and registers the cron schedules. Safe to run in
// several processes: createQueue and schedule are idempotent and one job is created per cron occurrence.
export async function startJobs(boss: PgBoss, queues: QueueDef[] = defaultQueues): Promise<void> {
  for (const def of queues) {
    await boss.createQueue(def.name, {
      ...(def.expireInSeconds !== undefined && { expireInSeconds: def.expireInSeconds }),
      ...(def.retryLimit !== undefined && { retryLimit: def.retryLimit }),
    });
    await boss.work(def.name, { localConcurrency: def.concurrency, includeMetadata: true }, async (jobs) => {
      for (const job of jobs) {
        const startedAt = performance.now();
        try {
          await def.handler(job.data as never);
        } catch (err) {
          const status = jobStatusAfterFailure(job.retryCount, job.retryLimit ?? def.retryLimit ?? DEFAULT_RETRY_LIMIT);
          console.error(jobLogLine(def.name, status, performance.now() - startedAt));
          throw err;
        }
        console.log(jobLogLine(def.name, "completed", performance.now() - startedAt));
      }
    });
    if (def.cron) {
      // missed: 'once' sends one job for the latest occurrence that came due while no worker ran (a deploy).
      await boss.schedule(def.name, def.cron, null, { tz: "UTC", missed: "once" });
    }
  }
}
