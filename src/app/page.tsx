import { count } from "drizzle-orm";
import { getDb } from "@/db/client";
import { notes } from "@/db/schema";
import { JobsDemo } from "./jobs-demo";

// Reads the database on every request, so it must not run at build time.
export const dynamic = "force-dynamic";

async function countNotes(): Promise<number | null> {
  try {
    const [row] = await getDb().select({ total: count() }).from(notes);
    return row.total;
  } catch {
    console.error("home page: database query failed");
    return null;
  }
}

export default async function Home() {
  const total = await countNotes();
  return (
    <main>
      <h1>App template</h1>
      <p>
        {total === null
          ? "The database is currently unavailable."
          : `Notes in the database: ${total}`}
      </p>
      <JobsDemo />
    </main>
  );
}
