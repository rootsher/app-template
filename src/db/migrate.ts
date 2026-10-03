// Run at container start, before the server. Bundled by esbuild for the runtime image.
import { Pool } from "pg";
import { runMigrations } from "./migrations";

const ATTEMPTS = 10;
const DELAY_MS = 2000;

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is not set");
  }
  const pool = new Pool({ connectionString, max: 1, connectionTimeoutMillis: 5000 });
  pool.on("error", (err: NodeJS.ErrnoException) => {
    console.error("database pool error", err.code ?? err.name);
  });
  try {
    // The database may still be starting: wait for it, but only for a bounded time.
    for (let attempt = 1; ; attempt++) {
      try {
        await pool.query("select 1");
        break;
      } catch (err) {
        if (attempt === ATTEMPTS) throw err;
        console.error(`database not reachable (attempt ${attempt}/${ATTEMPTS}), retrying`);
        await new Promise((resolve) => setTimeout(resolve, DELAY_MS));
      }
    }
    await runMigrations(pool);
    console.log("migrations applied");
  } finally {
    await pool.end();
  }
}

main().catch((err: unknown) => {
  console.error("migration failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
