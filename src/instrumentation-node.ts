import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { PgInstrumentation } from "@opentelemetry/instrumentation-pg";
import { NodeSDK } from "@opentelemetry/sdk-node";

// Next.js creates the request and render spans itself once a tracer is registered; PgInstrumentation adds one span
// per query. Query text keeps its placeholders ($1); parameter values are never recorded.
// On the VPS the exporter sends to Grafana Alloy (OTEL_EXPORTER_OTLP_ENDPOINT), which names the service after the app.
const sdk = new NodeSDK({
  traceExporter: new OTLPTraceExporter(),
  instrumentations: [new PgInstrumentation({ enhancedDatabaseReporting: false, requireParentSpan: true })],
});

sdk.start();

process.once("SIGTERM", () => {
  void sdk.shutdown();
});
