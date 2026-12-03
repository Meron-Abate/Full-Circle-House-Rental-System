# Home Rental & Relocation Platform

Full-service house rental and relocation platform for Addis Ababa, Ethiopia.
Find your home. Secure your agreement. Move in. We handle the rest.

- Product brief and discovery: [docs/stage-0-discovery.md](docs/stage-0-discovery.md)
- Stage 1 foundation notes: [docs/stage-1-foundation.md](docs/stage-1-foundation.md)

## Layout

```
apps/web/            Nuxt 3 web app (public site and portals — placeholder home page in Stage 1)
services/api/        NestJS modular monolith API (REST, Swagger, Prisma, BullMQ producer)
services/worker/     BullMQ worker (background jobs)
scripts/             Helper scripts (verify-stack)
docs/                Discovery and stage documentation
docker-compose.yml   PostgreSQL + PostGIS, Redis, and (profile "full") API, worker, web
```

## Prerequisites

- Node.js 24 (the CI image uses 24; 20.19+ should work)
- npm 10+ (ships with Node 24)
- Docker Desktop (for PostgreSQL/PostGIS and Redis)

## Quick start (local development)

```bash
# 1. Configuration: copy the example and adjust if needed (.env is never committed)
cp .env.example .env

# 2. Install all workspace dependencies
npm install

# 3. Start PostgreSQL/PostGIS and Redis
npm run dev:infra

# 4. Apply database migrations
npm run prisma:migrate:deploy --workspace @hrp/api

# 5. Start the API and worker (separate terminals)
npm run dev:api
npm run dev:worker

# 6. Start the web app (optional for Stage 1)
npm run dev:web

# 7. Verify the services talk to each other
npm run verify:stack
```

- API: http://localhost:3000/api/v1/health
- API docs (Swagger): http://localhost:3000/api/v1/docs
- Web: http://localhost:3001

### Ports

The defaults avoid common clashes with PostgreSQL and Redis already installed on a developer machine:

| Service    | Host port | Container port |
| ---------- | --------- | -------------- |
| PostgreSQL | 5434      | 5432           |
| Redis      | 16379     | 6379           |

Change them in `.env` (`POSTGRES_PORT`, `REDIS_PORT`) and keep `DATABASE_URL` in step.

### Full stack in Docker

```bash
docker compose --profile full up -d --build
```

## Common commands

| Command                                           | What it does                                                           |
| ------------------------------------------------- | ---------------------------------------------------------------------- |
| `npm run lint`                                    | ESLint across the repo                                                 |
| `npm run format:check`                            | Prettier check (use `npm run format` to fix)                           |
| `npm run typecheck`                               | TypeScript checks for each workspace                                   |
| `npm run test`                                    | Unit tests for API and worker                                          |
| `npm run build`                                   | Production builds for each workspace                                   |
| `npm run verify:stack`                            | End-to-end check: API health, then queue round trip through the worker |
| `npm run prisma:migrate:dev --workspace @hrp/api` | Create and apply a new migration                                       |

## Configuration

All services read the repository-root `.env`. `.env.example` lists every variable.
Configuration is validated at startup: the API refuses to start with a missing `DATABASE_URL` or an invalid port.

## Status

Stage 1 (project foundation): [docs/stage-1-foundation.md](docs/stage-1-foundation.md). Stage 2 (identity and authentication): [docs/stage-2-identity-auth.md](docs/stage-2-identity-auth.md). Stage 3 (property management): [docs/stage-3-properties.md](docs/stage-3-properties.md). Stage 4 (public website): [docs/stage-4-public-web.md](docs/stage-4-public-web.md).
Renter and landlord portals start in Stage 5.

## Authentication and admin (Stage 2)

- Sign-in and registration API: see Swagger at http://localhost:3000/api/v1/docs (`auth` tag).
- First administrator: set `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD` in `.env`, then run `npm run db:seed --workspace @hrp/api`. Change the password after first sign-in.
- Verification and reset codes are printed to the API console in development (`NOTIFICATION_TRANSPORT=log`). In production they are not delivered until Stage 13.

## Tests

```bash
npm run test                         # unit tests (API and worker)
docker exec hrp-postgres psql -U hrp -d hrp_dev -c "CREATE DATABASE hrp_test;"   # once
npm run test:e2e                     # end-to-end auth tests against hrp_test
```

Details: [docs/stage-2-identity-auth.md](docs/stage-2-identity-auth.md).
