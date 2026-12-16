export type JobStatus = "completed" | "failed" | "retry";

// One JSON line per finished job. Never the job data: logs are shipped unfiltered.
export function jobLogLine(queue: string, status: JobStatus, durationMs: number): string {
  return JSON.stringify({
    level: status === "completed" ? "info" : "error",
    msg: "job",
    queue,
    status,
    duration_ms: Math.round(durationMs),
  });
}

export function jobStatusAfterFailure(retryCount: number, retryLimit: number): JobStatus {
  return retryCount < retryLimit ? "retry" : "failed";
}
