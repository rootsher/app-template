export interface WorkerSettings {
  min: number;
  max: number;
  scaleUpQueued: number;
}

function positiveInt(env: Record<string, string | undefined>, name: string, fallback: number): number {
  const raw = env[name];
  if (raw === undefined || raw === "") return fallback;
  if (!/^\d+$/.test(raw) || Number(raw) < 1) {
    throw new Error(`${name} must be an integer >= 1`);
  }
  return Number(raw);
}

// WORKER_MIN (default 1), WORKER_MAX (default WORKER_MIN; equal values turn the autoscaler off),
// WORKER_SCALE_UP_QUEUED (default 10). Throws an Error with a clear message on a bad value.
export function parseWorkerSettings(env: Record<string, string | undefined> = process.env): WorkerSettings {
  const min = positiveInt(env, "WORKER_MIN", 1);
  const max = positiveInt(env, "WORKER_MAX", min);
  const scaleUpQueued = positiveInt(env, "WORKER_SCALE_UP_QUEUED", 10);
  if (max < min) throw new Error("WORKER_MAX must be >= WORKER_MIN");
  return { min, max, scaleUpQueued };
}
