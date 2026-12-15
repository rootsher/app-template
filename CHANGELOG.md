# Changelog

Notable changes to the template. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Apps created from
the template do not receive these changes automatically.

## [Unreleased]

### Changed

- README: stack, layout, the plain database role apps run as, and links to ops-stack.
- MIT license, badges in the README.
- `CONTRIBUTING.md`; README sections on decisions and contributing.

## 2026-10-06

### Added

- Next.js skeleton with lint and typecheck, health and readiness endpoints with tests.
- Database pool, example schema, Drizzle migrations and a startup migrator that refuses to start when a migration was
  skipped.
- Dockerfile, local Postgres compose file, CI through ops-stack's shared workflow.

### Fixed

- `public/` is shipped in the image; Next types are generated before typecheck.
- Every `.env` file except the example is ignored.
