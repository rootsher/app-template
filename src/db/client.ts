import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { POOL_MAX, requireDatabaseUrl } from "@/config";
import * as schema from "./schema";

let pool: Pool | undefined;

// Created on first use, so `next build` needs neither a database nor DATABASE_URL.
export function getPool(): Pool {
  if (pool) return pool;
  pool = new Pool({
    connectionString: requireDatabaseUrl(),
    max: POOL_MAX,
    connectionTimeoutMillis: 2000,
    query_timeout: 2000,
  });
  // Without a listener an idle-client error (e.g. database restart) would crash the process.
  // Log only the error code: messages may contain connection details.
  pool.on("error", (err: NodeJS.ErrnoException) => {
    console.error("database pool error", err.code ?? err.name);
  });
  return pool;
}

export function getDb() {
  return drizzle(getPool(), { schema });
}
