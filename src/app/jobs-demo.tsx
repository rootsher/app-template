"use client";

import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";

// Connects to the realtime service on the same origin (the gateway routes /socket.io to it), asks for an example job
// and shows the notification the worker sends when the job is done. socket.io reconnects on its own.
export function JobsDemo() {
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [status, setStatus] = useState("idle");

  useEffect(() => {
    // WebSocket only: one upgrade request per connection, no long-polling requests.
    const socket = io({ path: "/socket.io", transports: ["websocket"] });
    socketRef.current = socket;
    socket.on("connect", () => setConnected(true));
    socket.on("disconnect", () => setConnected(false));
    socket.on("job:done", () => setStatus("job:done received"));
    return () => {
      socket.disconnect();
    };
  }, []);

  async function start() {
    const socketId = socketRef.current?.id;
    if (!socketId) return;
    setStatus("job queued");
    try {
      const res = await fetch("/api/jobs/example", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ socketId }),
      });
      if (res.status !== 202) setStatus("could not queue the job");
    } catch {
      setStatus("could not queue the job");
    }
  }

  return (
    <section>
      <h2>Example job</h2>
      <p>Realtime: {connected ? "connected" : "not connected"}</p>
      <button type="button" onClick={start} disabled={!connected}>
        Run example job
      </button>
      <p>{status}</p>
    </section>
  );
}
