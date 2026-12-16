# Contributing

This repository is the starting point of every app run by [ops-stack](https://github.com/rootsher/ops-stack).
Changes here reach only apps created afterwards: existing apps never pick them up on their own.

## Before you open a PR

Check what an app must provide, in ops-stack's [`APP_CONTRACT.md`](https://github.com/rootsher/ops-stack/blob/main/APP_CONTRACT.md),
and the decisions behind the template in ops-stack's [ADRs](https://github.com/rootsher/ops-stack/tree/main/docs/adr)
(especially ADR-0009, the shared template and CI, and ADR-0014, the plain database role). A change that would break the
contract belongs in ops-stack first.

For anything beyond a small fix, open an issue first so the approach can be agreed before you invest in the diff.

## What belongs here

Only what every app needs: the Next.js skeleton, the database layer and migrations, health and readiness endpoints,
the Dockerfile and the CI caller. No auth, no UI library, nothing an app could add on its own.

## Local setup

```bash
$ cp .env.example .env
$ docker compose -f compose.dev.yaml up -d      # Postgres 18 on 127.0.0.1:5432
$ npm ci
$ npm run db:migrate
```

Before pushing, run what CI runs:

```bash
$ npm run lint
$ npm run typecheck
$ npm test
$ docker build .
```

## Making a change

- **Branching**: a small, low-risk change (docs, wording) can go straight to `main`. Anything else goes through a
  branch and PR; CI must be green before merging.
- **Commits**: [Conventional Commits](https://www.conventionalcommits.org) (`feat:`, `fix:`, `docs:`, `chore:`,
  `refactor:`, `test:`), English, no AI-tool trailers or mentions.
- **Migrations**: backward compatible only (add nullable or defaulted columns; drop or rename in a later deploy), and
  they must work as a plain database role, not a superuser. See the README, "Database and migrations".
- **Dependencies**: pinned to exact versions in `package.json`; update `package-lock.json` in the same commit.
- **Changelog**: add a line under `[Unreleased]` in [`CHANGELOG.md`](CHANGELOG.md).

## Opening the PR

Describe *why*, not just *what*; link the issue it resolves. CI (`ci.yml`, through ops-stack's shared workflow) runs
lint, typecheck, tests and the image checks, and must pass.
