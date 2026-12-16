import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  // Loaded by Node.js at run time, not bundled: the SDK's instrumentation hooks into `pg` as Node.js loads it.
  serverExternalPackages: [
    "@opentelemetry/sdk-node",
    "@opentelemetry/exporter-trace-otlp-http",
    "@opentelemetry/instrumentation-pg",
    "pg-boss",
    "@socket.io/postgres-emitter",
  ],
};

export default nextConfig;
