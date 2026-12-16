import type { AddressInfo } from "node:net";
import { io as connect, type Socket } from "socket.io-client";
import { afterAll, beforeAll, expect, test } from "vitest";
import { getPool } from "@/db/client";
import { emitToSocket } from "@/realtime/emitter";
import { startRealtime, type Realtime } from "@/realtime/server";
import { createTestDb, type TestDb } from "./helpers/test-db";

let testDb: TestDb;
let realtime: Realtime;
const sockets: Socket[] = [];

function client(origin?: string): Promise<Socket> {
  const { port } = realtime.http.address() as AddressInfo;
  const socket = connect(`http://127.0.0.1:${port}`, {
    path: "/socket.io",
    transports: ["websocket"],
    extraHeaders: { origin: origin ?? `http://127.0.0.1:${port}` },
    reconnection: false,
  });
  sockets.push(socket);
  return new Promise((resolve, reject) => {
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", reject);
  });
}

beforeAll(async () => {
  testDb = await createTestDb();
  realtime = await startRealtime(0);
  // The adapter starts listening in the background; give it a moment before the first NOTIFY.
  await new Promise((resolve) => setTimeout(resolve, 500));
});

afterAll(async () => {
  for (const socket of sockets) socket.disconnect();
  await realtime.close();
  await getPool().end();
  await testDb.drop();
});

test("an event emitted for a socket id reaches that socket only", async () => {
  const target = await client();
  const other = await client();
  const received: string[] = [];
  target.on("job:done", (payload: { queue: string }) => received.push(`target:${payload.queue}`));
  other.on("job:done", () => received.push("other"));

  await emitToSocket(target.id!, "job:done", { queue: "example" });

  const deadline = Date.now() + 5000;
  while (received.length === 0 && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
  // Leave time for a wrongly delivered copy to arrive at the other client.
  await new Promise((resolve) => setTimeout(resolve, 500));
  expect(received).toEqual(["target:example"]);
});

test("a handshake with a foreign Origin is refused", async () => {
  await expect(client("http://evil.example.net")).rejects.toBeTruthy();
});

test("emitToSocket never throws, also for a payload that is too large", async () => {
  const log = console.error;
  console.error = () => {};
  try {
    await expect(emitToSocket("x", "job:done", { big: "a".repeat(9000) })).resolves.toBeUndefined();
  } finally {
    console.error = log;
  }
});
