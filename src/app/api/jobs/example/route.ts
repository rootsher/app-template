import { errorCode } from "@/config";
import { QueueFullError, sendExampleJob } from "@/jobs/send";
import { isSameOrigin } from "@/lib/origin";

// Adds an example job. Reads the database, so it must not run at build time.
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };
// A socket.io id (20 characters of base64url). The id is only an address, not an authorization: whoever knows it can
// send that socket an event. Never accept a room name from a client in its place (for example "admins").
const SOCKET_ID = /^[A-Za-z0-9_-]{20}$/;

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
  if (typeof socketId !== "string" || !SOCKET_ID.test(socketId)) {
    return Response.json({ error: "invalid socketId" }, { status: 400, headers });
  }
  try {
    const id = await sendExampleJob(socketId);
    return Response.json({ id }, { status: 202, headers });
  } catch (err) {
    if (err instanceof QueueFullError) {
      return Response.json({ error: "too many jobs waiting" }, { status: 429, headers: { ...headers, "Retry-After": "10" } });
    }
    console.error("sending the example job failed", errorCode(err));
    return Response.json({ error: "unavailable" }, { status: 503, headers });
  }
}
