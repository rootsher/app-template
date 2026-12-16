FROM node:24.24.0-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# No step needs a database or any secret. worker.cjs and realtime.cjs are bundled like migrate.cjs; `pg` and `socket.io`
# stay outside the bundles because OpenTelemetry instruments them as Node.js loads them (see the runtime stage).
RUN npm run build \
 && npx esbuild src/db/migrate.ts --bundle --platform=node --format=cjs \
      --external:pg-native --outfile=dist/migrate.cjs \
 && node scripts/bundle.mjs

# The gateway (service "web"): Caddy in front of next and realtime. Run as user 65534 by docker-compose.yml.
FROM docker.io/library/caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0 AS gateway
COPY Caddyfile /etc/caddy/Caddyfile

# Production dependencies for worker.cjs and realtime.cjs (`pg`, `socket.io`), installed from the lockfile, in their
# own folder so that they cannot overwrite files of the Next.js standalone output. Found through NODE_PATH.
FROM node:24.24.0-alpine AS service-modules
WORKDIR /opt/realtime
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

# Last stage, so a plain `docker build .` gives the app image. One image runs next, worker and realtime.
FROM node:24.24.0-alpine AS runtime
WORKDIR /app
# OTEL_EXPORTER_OTLP_ENDPOINT: Grafana Alloy on every ops-stack VPS (traces only). Elsewhere set OTEL_SDK_DISABLED=true
# or another endpoint; an unreachable one only drops spans.
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000 \
    OTEL_EXPORTER_OTLP_ENDPOINT=http://169.254.77.1:4318 \
    OTEL_METRICS_EXPORTER=none \
    OTEL_LOGS_EXPORTER=none \
    NODE_PATH=/opt/realtime/node_modules
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/dist/migrate.cjs /app/dist/worker.cjs /app/dist/realtime.cjs ./
COPY --from=service-modules --chown=node:node /opt/realtime/node_modules /opt/realtime/node_modules
COPY --from=build --chown=node:node /app/drizzle ./drizzle
USER node
EXPOSE 3000
# Default: migrate first, then the server (the "next" service, and the old single-image deploy). A failed migration
# exits non-zero. exec makes node PID 1 so it receives SIGTERM. The "worker" and "realtime" services of
# docker-compose.yml run `node worker.cjs` and `node realtime.cjs` from this image instead.
CMD ["sh", "-c", "node migrate.cjs && exec node server.js"]
