import { PgBoss, type ConstructorOptions } from "pg-boss";
import { errorCode, POOL_MAX, requireDatabaseUrl } from "@/config";

// worker:   supervises queues and fires cron schedules; installs and migrates the pg-boss schema.
// producer: only sends jobs (next). Does not supervise, schedule or migrate.
// observer: only reads counts (the autoscaler of the worker's main process).
export type BossMode = "worker" | "producer" | "observer";

export function createBoss(mode: BossMode, overrides: ConstructorOptions = {}): PgBoss {
  const working = mode === "worker";
  const boss = new PgBoss({
    connectionString: requireDatabaseUrl(),
    max: POOL_MAX,
    supervise: working,
    schedule: working,
    migrate: working,
    createSchema: working,
    registerInstance: working,
    // Spans for send and process are on by default; this also stores the trace context on the job, so a trace that
    // starts in next continues in the worker.
    openTelemetry: { propagateContext: true },
    ...overrides,
  });
  // Without a listener an error event would crash the process. Code or name only: messages may hold connection details.
  boss.on("error", (err) => {
    console.error(JSON.stringify({ level: "error", msg: "pg-boss error", code: errorCode(err) }));
  });
  return boss;
}

// A started producer for the Next.js server. Created on first use, so `next build` needs no database. A failed start
// is not cached: the next call tries again (for example while the worker has not installed the schema yet). The failed
// instance is stopped first, because start() may have opened its pool before it failed.
let producer: Promise<PgBoss> | undefined;

export function getProducer(): Promise<PgBoss> {
  if (!producer) {
    const boss = createBoss("producer");
    producer = boss.start().catch(async (err: unknown) => {
      producer = undefined;
      await boss.stop({ graceful: false, timeout: 1000 }).catch(() => {});
      throw err;
    });
  }
  return producer;
}

// Stops the producer, if one was started (tests; the server process just exits).
export async function stopProducer(): Promise<void> {
  const started = producer;
  producer = undefined;
  if (!started) return;
  const boss = await started.catch(() => undefined);
  await boss?.stop({ graceful: false, timeout: 1000 });
}
