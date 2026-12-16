// Entry point of the worker service, bundled to dist/worker.cjs. The main process forks the worker processes.
import cluster from "node:cluster";
import { parseWorkerSettings } from "./src/worker/settings";
import { startTelemetry, telemetryEnabled } from "./src/telemetry";

async function main(): Promise<void> {
  if (cluster.isPrimary) {
    let settings;
    try {
      settings = parseWorkerSettings();
    } catch (err) {
      console.error(JSON.stringify({ level: "error", msg: (err as Error).message }));
      process.exit(1);
    }
    const { runPrimary } = await import("./src/worker/primary");
    runPrimary(settings);
    return;
  }
  // Telemetry starts before `pg` is loaded, so the query spans work.
  const sdk = telemetryEnabled() ? startTelemetry("worker") : undefined;
  const { runWorkerProcess } = await import("./src/worker/child");
  await runWorkerProcess();
  await sdk?.shutdown();
}

main().then(
  () => {
    if (!cluster.isPrimary) process.exit(0);
  },
  (err: unknown) => {
    console.error(JSON.stringify({ level: "error", msg: "worker failed", code: (err as NodeJS.ErrnoException)?.code ?? (err as Error)?.name }));
    process.exit(1);
  },
);
