import type { PgBoss } from "pg-boss";
import { queues } from "@/jobs";

// Ready jobs (waiting now, not deferred) across all queues, counted live. getQueueStats() would serve a cached
// reading that can be up to an hour old.
export async function countReadyJobs(boss: PgBoss, names: string[] = queues.map((q) => q.name)): Promise<number> {
  const { rows } = await boss.getDb().executeSql(
    "select count(*)::int as n from pgboss.job where name = any($1) and state in ('created', 'retry') and start_after <= now()",
    [names],
  );
  return rows[0].n as number;
}
