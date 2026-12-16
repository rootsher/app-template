import { randomBytes } from "node:crypto";
import { Pool } from "pg";

export interface TestDb {
  url: string;
  drop(): Promise<void>;
}

// A throwaway database next to the developer's, so their data is never touched. Sets DATABASE_URL to it (the code
// under test reads that variable) until drop() puts the original back.
export async function createTestDb(): Promise<TestDb> {
  const original = process.env.DATABASE_URL!;
  const admin = new Pool({ connectionString: original, max: 1 });
  const name = `test_${randomBytes(6).toString("hex")}`;
  await admin.query(`create database ${name}`);
  const url = new URL(original);
  url.pathname = `/${name}`;
  process.env.DATABASE_URL = url.toString();
  return {
    url: url.toString(),
    async drop() {
      process.env.DATABASE_URL = original;
      await admin.query(`drop database if exists ${name}`);
      await admin.end();
    },
  };
}

export async function waitFor<T>(read: () => Promise<T | undefined | false>, timeoutMs = 20_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error("timed out waiting for a condition");
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}
