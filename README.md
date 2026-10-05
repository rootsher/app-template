# app-template

Minimal template for personal apps: Next.js (App Router) + React + Node 24 + Postgres, with Drizzle migrations.
No auth, no UI library. Use "Use this template" on GitHub, or the `new-app` command in ops-stack.

## Local start

```sh
cp .env.example .env
docker compose up -d      # Postgres 18 on 127.0.0.1:5432
npm ci
npm run db:migrate
npm run dev
```

Checks: `npm run lint`, `npm run typecheck`, `npm test`. Tests use a real Postgres from `DATABASE_URL`
(from `.env` or the environment) and fail when it is unset. They create and drop their own throwaway database.

## Database and migrations

Schema: `src/db/schema.ts`. Change it, then `npm run db:generate` and commit the SQL in `drizzle/`.
The container applies pending migrations at every start, before the server; a failed migration stops the start,
so the previous version keeps running.

During a deploy the old and the new version run at the same time on the new schema. Write migrations
that are backward compatible: add columns as nullable or with a default, and drop or rename in a
later deploy, after no running version uses the old shape.

When another branch with a migration is merged before yours, delete your migration, rebase, and run
`npm run db:generate` again. An older migration is never applied, so the container refuses to start.

## What the deploy expects

- `Dockerfile` in the repo root, no build arguments or secrets. The server listens on port 3000.
- `DATABASE_URL` is the only required variable; without it the container exits at start.
- `GET /api/health` returns 200 while the process is up (no database access): use it for the platform health check.
- `GET /api/ready` returns 200 when the database answers, otherwise 503; it never returns details.
- Logs go to stdout/stderr.

A push to `main` deploys immediately and does not wait for CI. Work through pull requests and
merge only when CI is green.

Logs are shipped to Grafana unfiltered: never log secrets or personal data. Drizzle's error messages
contain the query parameters, so log `err.cause?.code`, not the error itself.
