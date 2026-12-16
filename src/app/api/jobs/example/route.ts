import { errorCode } from "@/config";
import { sendExampleJob } from "@/jobs/send";
import { isSameOrigin } from "@/lib/origin";

// Adds an example job. Reads the database, so it must not run at build time.
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };
const MAX_SOCKET_ID = 64;

export async function POST(request: Request) {
  if (!isSameOrigin(request.headers.get("origin"), request.headers.get("host"))) {
    return Response.json({ error: "forbidden" }, { status: 403, headers });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid body" }, { status: 400, headers });
  }
  const socketId = (body as { socketId?: unknown } | null)?.socketId;
  if (typeof socketId !== "string" || socketId.length === 0 || socketId.length > MAX_SOCKET_ID) {
    return Response.json({ error: "invalid socketId" }, { status: 400, headers });
  }
  try {
    const id = await sendExampleJob(socketId);
    return Response.json({ id }, { status: 202, headers });
  } catch (err) {
    console.error("sending the example job failed", errorCode(err));
    return Response.json({ error: "unavailable" }, { status: 503, headers });
  }
}
