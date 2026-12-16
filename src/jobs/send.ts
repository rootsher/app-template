import { getProducer } from "./boss";

// The example endpoint is public, so the template caps what it can pile up: beyond this many waiting jobs it answers
// 429 instead of adding more. An app that sends jobs from a public endpoint needs a limit like this (or a login).
export const EXAMPLE_MAX_WAITING = 50;

export class QueueFullError extends Error {
  constructor() {
    super("queue full");
    this.name = "QueueFullError";
  }
}

// Adds a job to the "example" queue. Returns the job id. Throws QueueFullError when too many jobs wait already.
export async function sendExampleJob(socketId: string): Promise<string | null> {
  const boss = await getProducer();
  // Counted live: pg-boss's own queue counters are refreshed by its monitor, not on every send.
  const { rows } = await boss
    .getDb()
    .executeSql(
      "select count(*)::int as n from pgboss.job where name = 'example' and state in ('created', 'retry')",
    );
  if ((rows[0] as { n: number }).n >= EXAMPLE_MAX_WAITING) throw new QueueFullError();
  return boss.send("example", { socketId });
}
