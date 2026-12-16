# app-template

[![CI](https://github.com/rootsher/app-template/actions/workflows/ci.yml/badge.svg)](https://github.com/rootsher/app-template/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-16-black.svg)](https://nextjs.org)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18-336791.svg)](https://www.postgresql.org)
[![Runs on ops-stack](https://img.shields.io/badge/runs%20on-ops--stack-2ea44f.svg)](https://github.com/rootsher/ops-stack)

A minimal starting point for a web app that runs under [ops-stack](https://github.com/rootsher/ops-stack): Next.js
(App Router) with React on Node 24, PostgreSQL 18 with Drizzle migrations, a background worker with cron schedules
(pg-boss), a WebSocket service (socket.io), a `docker-compose.yml` with a small gateway in front, health and readiness
endpoints, and CI through ops-stack's shared workflow. No auth, no UI library.

| | |
|---|---|
| Framework | Next.js 16 (App Router, standalone output), React 19 |
| Runtime | Node 24, four non-root services from `docker-compose.yml`; the gateway listens on port 3000 |
| Jobs | pg-boss in the app's own database: queues, retries, cron schedules, worker processes that scale with the backlog |
| Realtime | socket.io with the Postgres adapter, anonymous, same-origin only |
| Database | PostgreSQL 18, Drizzle ORM, SQL migrations applied at container start |
| Tests | Vitest against a real Postgres (each run creates and drops its own database) |
| CI | [`app-ci.yml`](https://github.com/rootsher/ops-stack/blob/main/.github/workflows/app-ci.yml) from ops-stack: lint, typecheck, tests, image checks |

## Getting started

Create a repository from this template with "Use this template" on GitHub, or let ops-stack's `new-app.yml` do it
together with the server, DNS, database and the first deploy.

```sh
cp .env.example .env
docker compose -f compose.dev.yaml up -d      # Postgres 18 on 127.0.0.1:5432
npm ci
npm run db:migrate
npm run dev               # http://localhost:3000
npm run dev:worker        # jobs and cron schedules, in a second terminal
npm run dev:realtime      # WebSockets on http://localhost:3001, in a third terminal
```

`compose.dev.yaml` is only the database. The production file is `docker-compose.yml` (next section); it is not named
`compose.yaml` so that a plain `docker compose up` cannot pick it up by accident. `next dev` has no gateway, so
the example button on the home page needs the full stack (CI starts it): in development the page shows "not connected".

Checks: `npm run lint`, `npm run typecheck`, `npm test`. `npm test` uses a real Postgres from `DATABASE_URL` (from
`.env` or the environment) and fails when it is unset; the tests create and drop their own throwaway database.
`npm run test:unit` runs only the tests that need no database.

## Services

`docker-compose.yml` describes four services. The platform knows only `web`.

| Service | What it is | Notes |
|---|---|---|
| `web` | Gateway (Caddy), port 3000 | `/socket.io` goes to `realtime`, everything else to `next`. No access log (the proxy in front keeps one). Healthy only when `next` answers |
| `next` | The Next.js server | Applies the database migrations before it starts |
| `worker` | Jobs and cron schedules | Starts after `next` is healthy, so the migrations have run. Stops gracefully within 30 s |
| `realtime` | WebSockets | One process, `GET /healthz` |

`next`, `worker` and `realtime` are one image started with different commands. Every service runs as a non-root user,
publishes no ports and gets all of the app's variables (including `DATABASE_URL`). The compose file must not name
ports, domains, `env_file`, `container_name`, `scale` or replicas: the platform adds the network, the domain and the
variables itself. Every deploy has a short gap while the old services stop and the new ones start; the VPS shows a
503 page in the meantime.

Every process keeps each of its database pools at 5 connections or fewer (`POOL_MAX` in `src/config.ts`). Mind the
total when you scale the worker: processes times pools.

## Jobs and cron schedules

Jobs run on [pg-boss](https://pgboss.io), which keeps them in the app's own database (schema `pgboss`): no extra
service, and the database backup covers them. The queues are listed in `src/jobs/index.ts`: name, concurrency
(how many jobs one process runs at once), handler, an optional cron expression, and optional `expireInSeconds` and
`retryLimit`. Two examples are included: `example` (a little CPU work, then a notification to the browser) and
`example-cron` (schedule from `EXAMPLE_CRON`, default `0 * * * *`, UTC).

- A cron occurrence creates one job however many worker processes run. `missed: 'once'` makes up one occurrence that
  came due while no worker ran, for example during a deploy. Never use Coolify's Scheduled Tasks for this: they live in
  the platform, not in the app.
- The Next.js server only sends jobs (`src/jobs/send.ts`, `POST /api/jobs/example`). It does not run workers or
  schedules and needs no database at build time. A failed job is retried up to its `retryLimit`.
- Handlers must be safe to run twice: a job is retried after a crash or after it exceeds `expireInSeconds`.

### Scaling the worker

The worker's main process forks worker processes (`node:cluster`). All three variables are optional:

| Variable | Default | Meaning |
|---|---|---|
| `WORKER_MIN` | 1 | Processes that always run |
| `WORKER_MAX` | `WORKER_MIN` | Upper limit. Equal to the minimum: no autoscaling |
| `WORKER_SCALE_UP_QUEUED` | 10 | Waiting jobs per process above which one more process is added |

With `WORKER_MAX` above `WORKER_MIN` the main process checks the number of ready jobs every 10 seconds: it adds a
process when more than `WORKER_SCALE_UP_QUEUED` times the running processes are waiting, and stops one when nothing
waits. Invalid values stop the service at start with a clear message. A worker process that dies makes the whole
service exit with an error, so the platform restarts it. Memory is limited (a 4 GB VPS also runs the rest of the
app), so scale in small steps.

## Realtime

`src/realtime/` runs socket.io at `/socket.io` with the Postgres adapter (LISTEN/NOTIFY, plus the table
`socket_io_attachments` for large payloads; the service creates it at start). There is no authentication: it is a
generic channel, so never send anything a visitor should not see. Each connection is in a room named after its own
socket id, and a job addresses the browser that asked for it by that id. `src/realtime/emitter.ts` publishes the message the adapter expects (NOTIFY on `socket.io#/`) itself: the
`@socket.io/postgres-emitter` package omits the namespace, so the adapter would ignore its events. The example on
the home page connects, posts its socket id to `/api/jobs/example` and shows the `job:done` event the worker sends.

- The server accepts a handshake only when its `Origin` header names the host it was sent to; a missing or foreign
  `Origin` is refused. The `POST /api/jobs/example` route applies the same check to every state-changing request.
- The browser client uses `transports: ["websocket"]`: no HTTP long-polling, so every realtime request is a single
  `101` upgrade. The latency panels in Grafana exclude status 101, and long-polling requests would distort them.
- socket.io reconnects on its own. Events sent while a browser is disconnected are lost.
- A socket id is an address, not an authorization: whoever knows it can send that socket an event. The example route
  accepts only a socket.io id (20 characters), never a room name. It is public, so it answers `429` once 50 jobs are
  waiting; an app that queues work from a public endpoint needs such a limit, or a login.
- `LISTEN` and `NOTIFY` need no privileges in PostgreSQL: any role that can connect to the app database (including
  the platform's read-only monitoring role) can read and send realtime messages. Never send secrets through realtime.

## Layout

```text
.
├── src/
│   ├── app/              pages and API routes (api/health, api/ready, api/jobs/example)
│   ├── db/               pool, schema, migrator
│   ├── jobs/             queue list (index.ts), example handlers, pg-boss setup, job log line
│   ├── worker/           main process: cluster, autoscaler, settings
│   ├── realtime/         socket.io server, emitter used by jobs
│   ├── lib/              Origin check
│   ├── telemetry.ts      OpenTelemetry setup shared by the services
│   └── instrumentation.ts
├── worker.ts             entry point of the worker service
├── realtime.ts           entry point of the realtime service
├── drizzle/              generated SQL migrations, committed
├── tests/                unit tests (tests/unit, no database) and tests against Postgres
├── Dockerfile            targets: build, gateway (Caddy), runtime (last: the app image)
├── Caddyfile             gateway configuration
├── docker-compose.yml    the four services, read by the platform at every deploy
├── compose.dev.yaml      local Postgres for development only
└── .github/workflows/    CI, calling ops-stack's shared workflow
```

## Database and migrations

Schema: `src/db/schema.ts`. Change it, then `npm run db:generate` and commit the SQL in `drizzle/`. The container
applies pending migrations at every start, before the server; a failed migration stops the start, so the previous
version keeps running.

In production the app connects as a plain database role, not a superuser. Migrations must work with it: no
untrusted extensions, no server-side file access.

During a deploy the old and the new version run at the same time on the new schema. Write migrations that are
backward compatible: add columns as nullable or with a default, and drop or rename in a later deploy, after no
running version uses the old shape.

When another branch with a migration is merged before yours, delete your migration, rebase, and run
`npm run db:generate` again. An older migration is never applied, so the container refuses to start.

## What the deploy expects

- `docker-compose.yml` in the repository root with a service `web` on port 3000, no build arguments or secrets.
- `DATABASE_URL` is the only required variable; without it the services exit at start.
- `GET /api/health` returns 200 while the process is up (no database access): the `web` health check uses it.
- `GET /api/ready` returns 200 when the database answers, otherwise 503; it never returns details.
- Logs go to stdout/stderr.

The full contract is in ops-stack's
[APP_CONTRACT.md](https://github.com/rootsher/ops-stack/blob/main/APP_CONTRACT.md).

A push to `main` deploys immediately and does not wait for CI. Work through pull requests and merge only when CI is
green.

## Telemetry

On an ops-stack VPS the app is observed without any setup:

- **Traces.** `src/instrumentation-node.ts` starts OpenTelemetry: Next.js request and render spans plus one span per
  database query (text with `$1` placeholders, never values). The image sends them to Grafana Alloy on the VPS
  (`OTEL_EXPORTER_OTLP_ENDPOINT` in the `Dockerfile`), which forwards them to Grafana Cloud. `next dev` and the
  tests send nothing; `OTEL_SDK_DISABLED=true` turns it off in a container.
- **Services.** `app.role` (`next`, `worker` or `realtime`) is a resource attribute of every span. pg-boss creates its
  own spans for sending and processing a job and stores the trace context on the job, so a trace that starts in `next`
  continues in the worker. The realtime service adds socket.io spans (`@opentelemetry/instrumentation-socket.io`).
  The `pg` and `socket.io` packages are not bundled into `worker.cjs` and `realtime.cjs` because instrumentation
  cannot hook into bundled code.
- **Browser.** With `FARO_URL` set on the running container (Coolify, runtime variable), `src/app/faro.tsx` loads
  Grafana Faro: JavaScript errors, Web Vitals and page views. Without it nothing is loaded.
- **HTTP traffic, logs and the database** are collected by the VPS itself, not by the app.

Log lines of the services are JSON, one per event, and never contain job data, connection ids, addresses or payloads:

- worker, per finished job: `{"level":"info","msg":"job","queue":"example","status":"completed","duration_ms":12}`
  (`status` is `completed`, `retry` or `failed`; `level` is `error` for the last two);
- realtime: `realtime connect` and `realtime disconnect`, and every 60 seconds `realtime stats` with `connections` and
  `events_per_min`.

Logs are shipped to Grafana unfiltered: never log secrets or personal data. Drizzle's error messages contain the query
parameters, so log `err.cause?.code`, not the error itself.

## License

MIT, see [`LICENSE`](LICENSE).

## Decisions and reasoning

The template's decisions are recorded in ops-stack's [ADRs](https://github.com/rootsher/ops-stack/tree/main/docs/adr),
mainly ADR-0009 (shared template and CI) and ADR-0014 (plain database role).

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Author

Konrad Kowalski ([@rootsher](https://github.com/rootsher)).
