# Stage 1 — Project Foundation

**Status:** Implemented locally. Awaiting review before Stage 2.
**Date:** 2026-12-02
**Written for:** the engineers who will build Stage 2 onward, and the product owner who approves each stage.

---

## 1. What was implemented

| Area         | Result                                                                                                                                        |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Monorepo     | npm workspaces: `apps/web`, `services/api`, `services/worker`. Root scripts for lint, format, typecheck, test, build.                         |
| Frontend     | Nuxt 3.21 app with Tailwind 4. Placeholder home page that shows live API and dependency status.                                               |
| API          | NestJS 12 modular monolith. Config validated at startup. Swagger at `/api/docs`. Consistent error envelope. Structured logs with request IDs. |
| Database     | PostgreSQL 16 with PostGIS 3.4 (Docker). Prisma 7 with the `pg` driver adapter. First migration enables PostGIS.                              |
| Queue        | Redis 7 (Docker). BullMQ queue `system` produced by the API.                                                                                  |
| Worker       | Node/TypeScript BullMQ consumer. Config validated. Graceful shutdown on SIGINT/SIGTERM. Handler registry by job name.                         |
| Health       | `GET /api/v1/health` checks PostgreSQL, PostGIS version and Redis. Returns 503 with the same body when a dependency is down.                  |
| Round trip   | `POST /api/v1/system/ping` enqueues a job; the worker processes it; `GET /api/v1/system/ping/:jobId` returns its result.                      |
| Verification | `npm run verify:stack` runs the health check and the round trip. Exit code 0 only if all checks pass.                                         |
| Quality      | ESLint 10 (flat config, TypeScript and Vue), Prettier, EditorConfig.                                                                          |
| Tests        | 8 API tests and 5 worker tests, run with `node:test` + `tsx`.                                                                                 |
| CI           | GitHub Actions workflow: format, lint, typecheck, migrate, unit tests, build, then the stack verification against a live API and worker.      |
| Containers   | `docker-compose.yml` with infra services and a `full` profile for API, worker and web. Dockerfiles per app.                                   |
| Docs         | `README.md` (quick start), this file, and the Stage 0 discovery document.                                                                     |

---

## 2. Verification performed

| Check                                              | Result                                                                                                  |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `npm run lint`                                     | Passes (0 errors, 0 warnings).                                                                          |
| `npm run format:check`                             | Passes.                                                                                                 |
| API `tsc --noEmit`                                 | Passes.                                                                                                 |
| API unit tests (8)                                 | Pass.                                                                                                   |
| Worker `tsc --noEmit` and unit tests (5)           | Pass.                                                                                                   |
| Nuxt production build                              | Passes.                                                                                                 |
| Prisma migration `foundation`                      | Applied to a fresh database.                                                                            |
| `GET /api/v1/health`                               | 200 — `database: up`, `redis: up`, PostGIS 3.4.                                                         |
| `POST /api/v1/system/ping` → worker → `GET` result | Job completed; the worker's result echoed the message back through the API.                             |
| `npm run verify:stack`                             | 3/3 checks passed, exit code 0.                                                                         |
| Docker images (API, worker)                        | Both build. The containerized stack passes `verify:stack` 3/3. Web image not yet built (see section 6). |

**Not yet verified:**

- The negative path of `verify:stack` (worker stopped). The script's message for it is written but was not exercised.
- The CI workflow has not run: there is no git remote yet.
- The web app has not been checked in a browser beyond the production build.

---

## 3. Files created

Root: `package.json`, `.gitignore`, `.dockerignore`, `.env.example`, `docker-compose.yml`, `eslint.config.mjs`, `.prettierrc.json`, `.prettierignore`, `.editorconfig`, `README.md`, `.github/workflows/ci.yml`, `scripts/verify-stack.mjs`.

API (`services/api/`): `package.json`, `tsconfig.json`, `nest-cli.json`, `prisma.config.ts`, `Dockerfile`, `prisma/schema.prisma`, `prisma/migrations/<timestamp>_foundation/migration.sql`, `src/main.ts`, `src/app.module.ts`, `src/config/env.validation.ts` (+ spec), `src/common/filters/all-exceptions.filter.ts` (+ spec), `src/shared/prisma/prisma.service.ts`, `src/shared/prisma/prisma.module.ts`, `src/shared/queue/queue.constants.ts`, `src/shared/queue/queue.module.ts`, `src/health/health.controller.ts`, `src/health/health.module.ts`, `src/system/system.controller.ts`, `src/system/system.module.ts`, `src/system/dto/ping.dto.ts`.

Worker (`services/worker/`): `package.json`, `tsconfig.json`, `Dockerfile`, `src/main.ts`, `src/config.ts` (+ test), `src/handlers.ts` (+ test).

Web (`apps/web/`): `package.json`, `nuxt.config.ts`, `Dockerfile`, `app.vue`, `assets/css/main.css`, `composables/useApiHealth.ts`, `pages/index.vue`.

Generated, not committed: `node_modules/`, `.env` (local secrets), `dist/`, `.output/`, `.nuxt/`.

---

## 4. Technical decisions

1. **Prisma 7.10.1, pinned.** The npm `latest` tag for Prisma points at an 8.0 release candidate, whose dependency tree did not resolve cleanly. The stable 7.10.1 is pinned at the root.
2. **Prisma uses a driver adapter.** Prisma 7 requires `@prisma/adapter-pg` and a `prisma.config.ts` for the datasource URL. The schema no longer contains a URL.
3. **PostGIS enabled through the schema** (`extensions = [postgis]`), so later migrations can use `geography` types. Location queries will go through a raw-SQL repository layer (see Stage 0, risk TR-6).
4. **API prefix is `api`, with URI versioning `v1`,** giving `/api/v1/...`. The first attempt used prefix `api/v1` together with versioning, which produced `/api/v1/v1/...`. This was found during testing and fixed.
5. **Environment is validated at startup.** The API refuses to boot with a missing `DATABASE_URL` or an invalid port. The worker does the same for its own variables.
6. **Errors use one envelope** (`statusCode`, `error`, `message`, `path`, `timestamp`, `requestId`). Stack traces and internal messages are never returned to clients.
7. **Redis health uses a real round trip** through BullMQ's public API (`getJobCounts`), not the internal Redis client. BullMQ 6 moved that client behind a backend abstraction.
8. **Worker is plain Node, not Nest.** It has no HTTP surface, so the Nest runtime adds weight without benefit. It shares the same queue names and job names through convention; a shared package can replace that when a second consumer appears.
9. **Tests use `node:test` with `tsx`,** not Jest. Nest 12 ships ESM, which Jest's CommonJS runner cannot load without extra configuration. One test runner for both services keeps the setup simple.
10. **`verify:stack` does not call `process.exit()`.** Calling it while keep-alive sockets were open triggered a libuv assertion on Windows. The script sets the exit code and lets the process drain.

---

## 5. Local environment notes (this machine)

These are local to the developer machine used for Stage 1, but the same clashes can happen on any workstation with PostgreSQL or Redis installed.

- **Host ports.** A native Windows PostgreSQL already listens on 5432, and ports 5433 and 6379/6380 were also taken. The containers therefore publish PostgreSQL on **5434** and Redis on **16379**. These are the defaults in `.env.example` and `docker-compose.yml`.
- **`127.0.0.1` instead of `localhost`.** On this machine, connections to `localhost` through the Docker and WSL port relay stalled and were then aborted, for both PostgreSQL and Redis. The `.env` files use `127.0.0.1`. Keep this if you see `Connection terminated unexpectedly` or `ECONNABORTED`.
- **Database name `hrp_dev`.** The first database name, `hrp`, was unusable: a PostGIS install inside it made Prisma ask for a schema reset. Prisma's safety guard refuses `migrate reset` when run by an automated agent, so no reset was forced. A new, empty database `hrp_dev` was created instead and is now the default. The older `hrp` database remains in the container, holding only PostGIS system objects and no application data; it can be dropped by hand if it is not wanted.

---

## 6. Docker

The API, worker and web images are built by `docker compose --profile full build`. The API image runs `prisma migrate deploy` before it starts serving traffic.

Outcome of the rebuild on 2026-12-02:

- **API image:** builds and runs. Fixed along the way: a wrong `prisma.config.ts` copy path, a stale `jest` entry in `tsconfig.json`, and a missing `@types/express`.
- **Worker image:** builds and runs. Fixed: `bullmq` and `dotenv` were not declared in the worker manifest (they only worked locally through root hoisting).
- **Containerized stack:** `hrp-api`, `hrp-worker`, `hrp-postgres` and `hrp-redis` run together. `npm run verify:stack` passes 3/3 against the containers.
- **Web image:** not yet built or run in Docker.

---

## 7. Incomplete and deferred

- Only one Nuxt app exists (`apps/web`). The brief's three frontends (public site, renter and landlord portals, admin dashboard) will be separate apps or route groups from Stage 4 onward. Nuxt UI or shadcn-vue is not yet added.
- The database holds only the PostGIS extension. Domain models start in Stage 2.
- No authentication yet. The `system` endpoints are open; they must be restricted to staff before any public deployment.
- No module-boundary lint rule yet. The modular structure is by folder convention only.
- No Sentry, Metabase, deployment workflow, or Cloudflare configuration. These belong to Stage 16–17.
- `.github/workflows/ci.yml` cannot run until the repository has a GitHub remote.
- Git is not initialised in this folder. The repository will be created before the first push.

---

## 8. Commands for the next developer

```bash
cp .env.example .env
npm install
npm run dev:infra
npm run prisma:migrate:deploy --workspace @hrp/api
npm run dev:api        # terminal 1
npm run dev:worker     # terminal 2
npm run verify:stack   # expect 3/3 passed
```
