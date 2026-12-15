export async function register() {
  // Fail at server start, not on the first request. Not set during `next build`.
  if (process.env.NEXT_PHASE !== "phase-production-build" && !process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is not set");
  }
  // Traces only in the Node.js server and only with somewhere to send them (the image sets the address).
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.OTEL_EXPORTER_OTLP_ENDPOINT &&
    process.env.OTEL_SDK_DISABLED !== "true"
  ) {
    await import("./instrumentation-node");
  }
}
