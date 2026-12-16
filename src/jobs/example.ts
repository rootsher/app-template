import { createHash } from "node:crypto";
import { emitToSocket } from "@/realtime/emitter";

export interface ExampleJobData {
  socketId?: string;
}

// A little CPU work, so the example has something to do.
function work(): string {
  let digest = "example";
  for (let i = 0; i < 200_000; i++) digest = createHash("sha256").update(digest).digest("hex");
  return digest;
}

export async function exampleHandler(data: ExampleJobData): Promise<void> {
  work();
  // Tell the browser that asked for the job. Missing id (e.g. the cron job): nobody to tell.
  if (typeof data.socketId === "string") await emitToSocket(data.socketId, "job:done", { queue: "example" });
}

export async function exampleCronHandler(): Promise<void> {
  work();
}
