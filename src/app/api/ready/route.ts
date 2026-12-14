import { getPool } from "@/db/client";

// Readiness: the database answers. Never returns error details to the caller.
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    await getPool().query("select 1");
    return Response.json({ status: "ok" }, { headers });
  } catch (err) {
    // Code or name only: messages can contain connection details.
    const e = err as NodeJS.ErrnoException;
    console.error("readiness check failed", e.code ?? e.name);
    return Response.json({ status: "unavailable" }, { status: 503, headers });
  }
}
