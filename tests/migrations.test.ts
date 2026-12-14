import { randomBytes } from "node:crypto";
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
