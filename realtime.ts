// Entry point of the realtime service, bundled to dist/realtime.cjs.
import { SocketIoInstrumentation } from "@opentelemetry/instrumentation-socket.io";
import { startTelemetry, telemetryEnabled } from "./src/telemetry";

async function main(): Promise<void> {
  // Telemetry starts before `socket.io` and `pg` are loaded: the instrumentations hook into them as they load.
  const sdk = telemetryEnabled() ? startTelemetry("realtime", [new SocketIoInstrumentation()]) : undefined;
  const { startRealtime } = await import("./src/realtime/server");
  const port = Number(process.env.PORT) || 3001;
  const realtime = await startRealtime(port);
  console.log(JSON.stringify({ level: "info", msg: "realtime listening", port }));

  await new Promise<void>((resolve) => {
    process.once("SIGTERM", resolve);
    process.once("SIGINT", resolve);
  });
  await realtime.close();
  await sdk?.shutdown();
}

main().then(
  () => process.exit(0),
  (err: unknown) => {
    console.error(JSON.stringify({ level: "error", msg: "realtime failed", code: (err as NodeJS.ErrnoException)?.code ?? (err as Error)?.name }));
    process.exit(1);
  },
);
