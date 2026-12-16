import { errorCode } from "@/config";
import { getPool } from "@/db/client";
import { createBoss } from "@/jobs/boss";
import { startJobs } from "@/jobs/start";

// Finish running jobs, then stop. Must stay below the primary's shutdown limit.
const STOP_TIMEOUT_MS = 20_000;

// One worker process: runs the jobs of every queue. Returns when the process has stopped.
export async function runWorkerProcess(): Promise<void> {
  // A failed realtime event must never take the process down (the emitter reports errors asynchronously).
  process.on("unhandledRejection", (reason) => {
    console.error(JSON.stringify({ level: "error", msg: "unhandled rejection", code: errorCode(reason) }));
  });

  const boss = createBoss("worker");
  await boss.start({ attempts: 10 });
  await startJobs(boss);

  await new Promise<void>((resolve) => {
    const stop = () => resolve();
    process.once("SIGTERM", stop);
    process.once("SIGINT", stop);
  });
  await boss.stop({ graceful: true, timeout: STOP_TIMEOUT_MS });
  await getPool().end().catch(() => {});
}
