import { Emitter } from "@socket.io/postgres-emitter";
import { getPool } from "@/db/client";

let emitter: Emitter | undefined;

// Sends events to the realtime service through the database (NOTIFY). Created on first use.
export function getEmitter(): Emitter {
  emitter ??= new Emitter(getPool());
  return emitter;
}

// Every socket is in a room named after its own id, so the id is an address. Delivery is best effort and a
// failure never reaches the caller: the work behind the event has already been done.
export function emitToSocket(socketId: string, event: string, payload: object): void {
  try {
    getEmitter().to(socketId).emit(event, payload);
  } catch {
    console.error(JSON.stringify({ level: "error", msg: "realtime emit failed" }));
  }
}
