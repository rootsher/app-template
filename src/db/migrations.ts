import path from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import type { Pool } from "pg";

export async function runMigrations(
  pool: Pool,
  migrationsFolder = path.resolve("drizzle"),
): Promise<void> {
  await migrate(drizzle(pool), { migrationsFolder });

  // Drizzle skips, without an error, any migration older than the newest applied one. That happens
  // when two branches each add a migration and the older one is merged last.
  const { rows } = await pool.query<{ created_at: string }>(
    "select created_at from drizzle.__drizzle_migrations",
  );
  const applied = new Set(rows.map((row) => Number(row.created_at)));
  const skipped = readMigrationFiles({ migrationsFolder }).filter(
    (migration) => !applied.has(migration.folderMillis),
  );
  if (skipped.length > 0) {
    throw new Error(
      `${skipped.length} migration(s) are older than the newest applied one and were skipped: ` +
        "delete them and run `npm run db:generate` again on top of main",
    );
  }
}
