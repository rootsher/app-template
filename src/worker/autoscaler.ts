import type { WorkerSettings } from "./settings";

export type ScaleDecision = "up" | "down" | "hold";

// One step at a time. Up: more ready jobs than `scaleUpQueued` per running process, below the maximum.
// Down: nothing is ready, above the minimum.
export function decideScale(current: number, queued: number, settings: WorkerSettings): ScaleDecision {
  if (queued > current * settings.scaleUpQueued && current < settings.max) return "up";
  if (queued === 0 && current > settings.min) return "down";
  return "hold";
}
