import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { PgInstrumentation } from "@opentelemetry/instrumentation-pg";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { NodeSDK } from "@opentelemetry/sdk-node";

type Instrumentations = NonNullable<NonNullable<ConstructorParameters<typeof NodeSDK>[0]>["instrumentations"]>;

export type AppRole = "next" | "worker" | "realtime";

export function appRole(): AppRole {
  const role = process.env.APP_ROLE;
  return role === "worker" || role === "realtime" ? role : "next";
}

// Traces only, and only with somewhere to send them (the image sets the address).
export function telemetryEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.OTEL_EXPORTER_OTLP_ENDPOINT) && env.OTEL_SDK_DISABLED !== "true";
}

// One SDK setup for every service. The `app.role` resource attribute tells the services of one app apart (Alloy sets
// `service.name` to the app). PgInstrumentation adds one span per query: the text keeps its placeholders ($1),
// parameter values are never recorded. Call it before anything loads `pg` (or `socket.io`), because the
// instrumentations hook into modules as Node.js loads them.
export function startTelemetry(role: AppRole, extraInstrumentations: Instrumentations = []): NodeSDK {
  const sdk = new NodeSDK({
    resource: resourceFromAttributes({ "app.role": role }),
    traceExporter: new OTLPTraceExporter(),
    instrumentations: [
      new PgInstrumentation({ enhancedDatabaseReporting: false, requireParentSpan: true }),
      ...extraInstrumentations,
    ],
  });
  sdk.start();
  return sdk;
}
