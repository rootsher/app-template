import { createServer, type Server as HttpServer } from "node:http";
import { createAdapter } from "@socket.io/postgres-adapter";
import { Pool } from "pg";
import { Server } from "socket.io";
import { errorCode, POOL_MAX, requireDatabaseUrl } from "@/config";
import { isSameOrigin } from "@/lib/origin";

const STATS_INTERVAL_MS = 60_000;

// Log lines carry no connection ids, addresses or event payloads.
export function logLine(msg: string, extra: object = {}): void {
  console.log(JSON.stringify({ level: "info", msg, ...extra }));
}

export interface Realtime {
  http: HttpServer;
  io: Server;
  close(): Promise<void>;
}

// Anonymous on purpose: any browser on the app's own origin may connect. Each socket is in a room named after its own
// id, so a job can address "the browser that asked for it" (see src/realtime/emitter.ts).
export async function startRealtime(port: number, connectionString = requireDatabaseUrl()): Promise<Realtime> {
  const pool = new Pool({ connectionString, max: POOL_MAX });
  pool.on("error", (err) => {
    console.error(JSON.stringify({ level: "error", msg: "database pool error", code: errorCode(err) }));
  });
  // The adapter keeps a connection for LISTEN and uses this table for payloads over 8000 bytes or with binary data.
  await pool.query(
    `create table if not exists socket_io_attachments (
       id bigserial unique,
       created_at timestamptz default now(),
       payload bytea
     )`,
  );

  const http = createServer((req, res) => {
    if (req.method === "GET" && req.url === "/healthz") {
      res.writeHead(200, { "Content-Type": "text/plain", "Cache-Control": "no-store" }).end("ok");
      return;
    }
    res.writeHead(404).end();
  });

  const io = new Server(http, {
    path: "/socket.io",
    // WebSocket only: one upgrade request per connection, no long-polling requests.
    transports: ["websocket"],
    allowRequest: (req, callback) => {
      callback(null, isSameOrigin(req.headers.origin, req.headers.host));
    },
  });
  io.adapter(
    createAdapter(pool, {
      errorHandler: (err) => {
        console.error(JSON.stringify({ level: "error", msg: "adapter error", code: errorCode(err) }));
      },
    }),
  );

  let delivered = 0;
  io.engine.on("connection", (raw) => {
    raw.on("packetCreate", (packet: { type: string }) => {
      if (packet.type === "message") delivered++;
    });
  });
  io.on("connection", (socket) => {
    logLine("realtime connect");
    socket.on("disconnect", () => logLine("realtime disconnect"));
  });

  const stats = setInterval(() => {
    logLine("realtime stats", { connections: io.engine.clientsCount, events_per_min: delivered });
    delivered = 0;
  }, STATS_INTERVAL_MS);
  stats.unref();

  await new Promise<void>((resolve, reject) => {
    http.once("error", reject);
    http.listen(port, "0.0.0.0", resolve);
  });

  return {
    http,
    io,
    async close() {
      clearInterval(stats);
      await io.close();
      await pool.end().catch(() => {});
    },
  };
}
