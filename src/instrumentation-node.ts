import { appRole, startTelemetry } from "./telemetry";

// Next.js creates the request and render spans itself once a tracer is registered; the shared setup adds one span per
// database query. On the VPS the exporter sends to Grafana Alloy (OTEL_EXPORTER_OTLP_ENDPOINT), which names the
// service after the app.
const sdk = startTelemetry(appRole());

process.once("SIGTERM", () => {
  void sdk.shutdown();
});
