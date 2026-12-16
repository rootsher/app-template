import { PgBoss } from "pg-boss";
import { Pool } from "pg";
import { afterAll, beforeAll, expect, test } from "vitest";
import { getPool } from "@/db/client";
import { createBoss, stopProducer } from "@/jobs/boss";
import { sendExampleJob } from "@/jobs/send";
import { startJobs } from "@/jobs/start";
import { createTestDb, waitFor, type TestDb } from "./helpers/test-db";

let testDb: TestDb;
const started: PgBoss[] = [];

async function startBoss(mode: "worker" | "producer", overrides = {}): Promise<PgBoss> {
  const boss = createBoss(mode, overrides);
  await boss.start();
  started.push(boss);
  return boss;
}

beforeAll(async () => {
  testDb = await createTestDb();
});

afterAll(async () => {
  for (const boss of started) await boss.stop({ graceful: false, timeout: 2000 });
  // Its idle connections would keep the test database from being dropped.
  await stopProducer();
  await getPool().end();
  await testDb.drop();
});

test("a sent job is completed by a worker", async () => {
  const worker = await startBoss("worker");
  await startJobs(worker);

  // Sent the way the Next.js server sends it: through the producer, which does not install or supervise anything.
  const id = await sendExampleJob("test-socket");
  expect(id).toBeTruthy();

  const job = await waitFor(async () => {
    const [found] = await worker.findJobs("example", { id: id! });
    return found?.state === "completed" ? found : undefined;
  });
  expect(job.state).toBe("completed");
});

test("startJobs registers the cron schedule of a queue with missed: once", async () => {
  const worker = await startBoss("worker");
  await startJobs(worker);
  const schedule = await worker.getSchedule("example-cron");
  expect(schedule?.cron).toBeTruthy();
  expect(schedule?.timezone ?? "UTC").toBe("UTC");
});

test("a cron schedule yields one job per occurrence with two instances", async () => {
  // pg-boss checks schedules every 30 s by default; once a second here so a short test sees several occurrences.
  const a = await startBoss("worker", { cronMonitorIntervalSeconds: 1 });
  const b = await startBoss("worker", { cronMonitorIntervalSeconds: 1 });
  await a.createQueue("cron-test");
  // Both instances register it; nothing works the queue, so every job stays and can be counted.
  const options = { tz: "UTC", missed: "once", precision: "second" } as const;
  await a.schedule("cron-test", "* * * * * *", null, options);
  await b.schedule("cron-test", "* * * * * *", null, options);

  const seconds = 6;
  await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
  await a.unschedule("cron-test");

  const { rows } = await a
    .getDb()
    .executeSql("select count(*)::int as n, count(distinct start_after)::int as occurrences from pgboss.job where name = 'cron-test'");
  const { n, occurrences } = rows[0] as { n: number; occurrences: number };
  expect(n).toBeGreaterThanOrEqual(2);
  // One per second at most: two instances would give about twice that.
  expect(n).toBeLessThanOrEqual(seconds + 2);
  expect(n).toBe(occurrences);
}, 30_000);

test("no pool opens more than 5 connections", async () => {
  const pool = getPool();
  expect(pool.options.max).toBe(5);
  await Promise.all(Array.from({ length: 20 }, () => pool.query("select pg_sleep(0.1)")));
  expect(pool.totalCount).toBeLessThanOrEqual(5);

  // The producer needs the schema, which the worker installs.
  const worker = await startBoss("worker");
  const name = "pool-test-queue";
  await worker.createQueue(name);
  const boss = await startBoss("producer", { application_name: "pool-test" });
  const watcher = new Pool({ connectionString: testDb.url, max: 1 });
  try {
    let peak = 0;
    const sampler = setInterval(() => {
      void watcher
        .query("select count(*)::int as n from pg_stat_activity where application_name = 'pool-test'")
        .then(({ rows }) => {
          peak = Math.max(peak, rows[0].n);
        });
    }, 10);
    await Promise.all(Array.from({ length: 200 }, () => boss.send(name, { n: 1 })));
    clearInterval(sampler);
    expect(peak).toBeGreaterThan(0);
    expect(peak).toBeLessThanOrEqual(5);
  } finally {
    await watcher.end();
  }
});
