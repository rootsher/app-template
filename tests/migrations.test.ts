import { randomBytes } from "node:crypto";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { Pool } from "pg";
import { afterAll, beforeAll, expect, test } from "vitest";
import { runMigrations } from "@/db/migrations";

// Each run uses its own throwaway database, so the developer's data is never touched.
const admin = new Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
const dbName = `test_${randomBytes(6).toString("hex")}`;
let pool: Pool;

beforeAll(async () => {
  await admin.query(`create database ${dbName}`);
  const url = new URL(process.env.DATABASE_URL!);
  url.pathname = `/${dbName}`;
  pool = new Pool({ connectionString: url.toString(), max: 1 });
});

afterAll(async () => {
  await pool?.end();
  // Not "with (force)": it would kill the connection that is still closing and raise an unhandled
  // error. Postgres itself waits a few seconds for closing connections.
  await admin.query(`drop database if exists ${dbName}`);
  await admin.end();
});

test("migrations apply and are repeatable", async () => {
  await runMigrations(pool);
  await runMigrations(pool);
  const { rows } = await pool.query("select count(*)::int as n from notes");
  expect(rows[0].n).toBe(0);
});

test("a migration older than the newest applied one is an error, not skipped silently", async () => {
  const folder = await mkdtemp(path.join(tmpdir(), "migrations-"));
  try {
    await cp("drizzle", folder, { recursive: true });
    const journalFile = path.join(folder, "meta/_journal.json");
    const journal = JSON.parse(await readFile(journalFile, "utf8"));
    journal.entries.push({ ...journal.entries[0], idx: 999, when: 1, tag: "9999_late" });
    await writeFile(journalFile, JSON.stringify(journal));
    await writeFile(path.join(folder, "9999_late.sql"), "create table late (id integer);");
    await expect(runMigrations(pool, folder)).rejects.toThrow(/skipped/);
  } finally {
    await rm(folder, { recursive: true });
  }
});
