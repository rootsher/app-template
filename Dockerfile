FROM node:24.24.0-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Neither step needs a database or any secret.
RUN npm run build \
 && npx esbuild src/db/migrate.ts --bundle --platform=node --format=cjs \
      --external:pg-native --outfile=dist/migrate.cjs

FROM node:24.24.0-alpine
WORKDIR /app
# OTEL_EXPORTER_OTLP_ENDPOINT: Grafana Alloy on every ops-stack VPS (traces only). Elsewhere set OTEL_SDK_DISABLED=true
# or another endpoint; an unreachable one only drops spans.
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    OTEL_EXPORTER_OTLP_ENDPOINT=http://169.254.77.1:4318 \
    OTEL_METRICS_EXPORTER=none \
    OTEL_LOGS_EXPORTER=none
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/dist/migrate.cjs ./migrate.cjs
COPY --from=build --chown=node:node /app/drizzle ./drizzle
USER node
EXPOSE 3000
# Migrate first; a failed migration exits non-zero. exec makes node PID 1 so it receives SIGTERM.
CMD ["sh", "-c", "node migrate.cjs && exec node server.js"]
