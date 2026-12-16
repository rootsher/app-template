import cluster, { type Worker } from "node:cluster";
import type { PgBoss } from "pg-boss";
import { errorCode } from "@/config";
import { createBoss } from "@/jobs/boss";
import { decideScale } from "./autoscaler";
import { countReadyJobs } from "./queued";
import type { WorkerSettings } from "./settings";

const SCALE_INTERVAL_MS = 10_000;
// Children get this long to finish their jobs after SIGTERM; the container's stop_grace_period is longer.
const SHUTDOWN_MS = 25_000;

function log(level: "info" | "error", msg: string, extra: object = {}): void {
  (level === "error" ? console.error : console.log)(JSON.stringify({ level, msg, ...extra }));
}

// The main process runs no jobs. It forks the worker processes, scales them when WORKER_MAX > WORKER_MIN, and exits
// non-zero when a process dies unexpectedly, so the container is restarted.
export function runPrimary(settings: WorkerSettings): void {
  const expected = new Set<Worker>();
  let shuttingDown = false;
  let exitCode = 0;
  let timer: NodeJS.Timeout | undefined;
  let observer: PgBoss | undefined;

  // Node.js removes a worker from cluster.workers only once its process has exited and its IPC channel has closed, in
  // either order, so a worker can still be listed when its "exit" event arrives. isDead() is true from that event on.
  const alive = () => Object.values(cluster.workers ?? {}).filter((w): w is Worker => !!w && !w.isDead());
  const running = () => alive().filter((w) => !expected.has(w));

  function finishIfDone(): void {
    if (shuttingDown && alive().length === 0) process.exit(exitCode);
  }

  function shutdown(code: number): void {
    if (shuttingDown) return;
    shuttingDown = true;
    exitCode = code;
    if (timer) clearInterval(timer);
    for (const w of Object.values(cluster.workers ?? {})) {
      if (w) {
        expected.add(w);
        w.process.kill("SIGTERM");
      }
    }
    setTimeout(() => {
      log("error", "worker processes did not stop in time");
      for (const w of Object.values(cluster.workers ?? {})) w?.process.kill("SIGKILL");
      process.exit(1);
    }, SHUTDOWN_MS).unref();
    // The observer closes its pool in the background; it must not delay the exit.
    void observer?.stop({ graceful: false, timeout: 1000 }).catch(() => {});
    finishIfDone();
  }

  cluster.on("exit", (worker, code, signal) => {
    if (expected.delete(worker)) {
      finishIfDone();
      return;
    }
    log("error", "worker process exited unexpectedly", { code, signal });
    shutdown(1);
  });

  for (let i = 0; i < settings.min; i++) cluster.fork();
  log("info", "worker started", { processes: settings.min, max: settings.max });

  process.on("SIGTERM", () => shutdown(0));
  process.on("SIGINT", () => shutdown(0));

  if (settings.max > settings.min) {
    // One round at a time: a slow database must not let rounds overlap (two observers, two forks for one reading).
    let scaling = false;
    timer = setInterval(() => {
      if (scaling) return;
      scaling = true;
      void scaleOnce()
        .catch((err: unknown) => log("error", "autoscaler failed", { code: errorCode(err) }))
        .finally(() => {
          scaling = false;
        });
    }, SCALE_INTERVAL_MS);
  }

  // Undefined once the process is stopping.
  async function getObserver(): Promise<PgBoss | undefined> {
    if (observer) return observer;
    const boss = createBoss("observer");
    try {
      await boss.start();
    } catch (err) {
      await boss.stop({ graceful: false, timeout: 1000 }).catch(() => {});
      throw err;
    }
    if (shuttingDown) {
      // Started while the process was stopping: shutdown() could not stop it.
      void boss.stop({ graceful: false, timeout: 1000 }).catch(() => {});
      return undefined;
    }
    observer = boss;
    return boss;
  }

  async function scaleOnce(): Promise<void> {
    if (shuttingDown) return;
    const boss = await getObserver();
    if (!boss) return;
    const queued = await countReadyJobs(boss);
    const current = running();
    const decision = decideScale(current.length, queued, settings);
    if (shuttingDown) return;
    if (decision === "up") {
      cluster.fork();
      log("info", "worker scaled up", { processes: current.length + 1 });
    } else if (decision === "down") {
      const victim = current[current.length - 1];
      expected.add(victim);
      victim.process.kill("SIGTERM");
      log("info", "worker scaled down", { processes: current.length - 1 });
    }
  }
}
