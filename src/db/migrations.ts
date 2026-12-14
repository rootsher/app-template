import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import type { Pool } from "pg";

export async function runMigrations(pool: Pool): Promise<void> {
  const migrationsFolder = path.resolve(process.env.MIGRATIONS_DIR ?? "drizzle");
  await migrate(drizzle(pool), { migrationsFolder });
}
