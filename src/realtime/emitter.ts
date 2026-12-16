import { errorCode } from "@/config";
import { getPool } from "@/db/client";

// Same as the adapter's defaults (@socket.io/postgres-adapter 0.5.0): channel "<channelPrefix>#<namespace>" and the
// NOTIFY payload limit. A bigger message would need the attachments table; events here are small.
const CHANNEL = "socket.io#/";
const PAYLOAD_LIMIT = 8000;

function fail(msg: string, code?: string): void {
  console.error(JSON.stringify({ level: "error", msg, ...(code && { code }) }));
}

// Sends an event to one browser through the database (NOTIFY); the realtime service delivers it.
//
// This is the message the adapter's ClusterAdapter expects from another server of the cluster (BROADCAST, type 3, with
// the namespace on top level). @socket.io/postgres-emitter leaves the namespace out, so the adapter drops its
// messages: do not replace this with that package. Every socket is in a room named after its own id, so the id is an
// address. Best effort: a failure is logged (code only, never the payload) and never reaches the caller, because the
// work behind the event has already been done.
export async function emitToSocket(socketId: string, event: string, payload: object): Promise<void> {
  try {
    const message = JSON.stringify({
      uid: "emitter",
      nsp: "/",
      type: 3,
      data: {
        packet: { type: 2, data: [event, payload], nsp: "/" },
        opts: { rooms: [socketId], except: [], flags: {} },
      },
    });
    if (Buffer.byteLength(message) > PAYLOAD_LIMIT) {
      fail("realtime emit refused: payload too large");
      return;
    }
    await getPool().query("SELECT pg_notify($1, $2)", [CHANNEL, message]);
  } catch (err) {
    fail("realtime emit failed", errorCode(err));
  }
}
