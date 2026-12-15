# app-template

[![CI](https://github.com/rootsher/app-template/actions/workflows/ci.yml/badge.svg)](https://github.com/rootsher/app-template/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-16-black.svg)](https://nextjs.org)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-18-336791.svg)](https://www.postgresql.org)
[![Runs on ops-stack](https://img.shields.io/badge/runs%20on-ops--stack-2ea44f.svg)](https://github.com/rootsher/ops-stack)

A minimal starting point for a web app that runs under [ops-stack](https://github.com/rootsher/ops-stack): Next.js
(App Router) with React on Node 24, PostgreSQL 18 with Drizzle migrations, a production Dockerfile, health and
readiness endpoints, and CI through ops-stack's shared workflow. No auth, no UI library.

| | |
|---|---|
| Framework | Next.js 16 (App Router, standalone output), React 19 |
| Runtime | Node 24, non-root container on port 3000 |
| Database | PostgreSQL 18, Drizzle ORM, SQL migrations applied at container start |
| Tests | Vitest against a real Postgres (each run creates and drops its own database) |
| CI | [`app-ci.yml`](https://github.com/rootsher/ops-stack/blob/main/.github/workflows/app-ci.yml) from ops-stack: lint, typecheck, tests, image checks |

## Getting started

Create a repository from this template with "Use this template" on GitHub, or let ops-stack's `new-app.yml` do it
together with the server, DNS, database and the first deploy.

```sh
cp .env.example .env
docker compose up -d      # Postgres 18 on 127.0.0.1:5432
npm ci
npm run db:migrate
npm run dev               # http://localhost:3000
```

Checks: `npm run lint`, `npm run typecheck`, `npm test`. Tests use a real Postgres from `DATABASE_URL` (from `.env`
or the environment) and fail when it is unset. They create and drop their own throwaway database.

## Layout

```text
.
├── src/
│   ├── app/              pages and API routes (api/health, api/ready)
│   ├── db/               pool, schema, migrator
│   └── instrumentation.ts
├── drizzle/              generated SQL migrations, committed
├── tests/                API and migration tests
├── Dockerfile            build, then a small runtime image that migrates and starts the server
├── compose.yaml          local Postgres for development only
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

- `Dockerfile` in the repository root, no build arguments or secrets. The server listens on port 3000.
- `DATABASE_URL` is the only required variable; without it the container exits at start.
- `GET /api/health` returns 200 while the process is up (no database access): use it for the platform health check.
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
- **Browser.** With `FARO_URL` set on the running container (Coolify, runtime variable), `src/app/faro.tsx` loads
  Grafana Faro: JavaScript errors, Web Vitals and page views. Without it nothing is loaded.
- **HTTP traffic, logs and the database** are collected by the VPS itself, not by the app.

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
