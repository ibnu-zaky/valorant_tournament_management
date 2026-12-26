# Valorant Tournament Manager

A self-hosted monorepo for managing Valorant tournaments. Built with Next.js (App Router), Express API, Python OCR worker, and PostgreSQL.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Web   | Next.js 14 (App Router), TypeScript, Tailwind CSS |
| API   | Express, TypeScript, Socket.io, Prisma |
| OCR   | FastAPI, OpenCV, RapidOCR |
| DB    | PostgreSQL 15 |
| JS package manager | Bun 1.4.4 (Node.js 20 remains the production runtime) |

## Directory Structure

```
valorant_tournament_management/
├── docker-compose.yml
├── .env.example
├── README.md
├── apps/
│   ├── web/          # Next.js frontend
│   └── api/          # Express API
└── services/
    └── ocr-worker/   # Python OCR service
```

## Environment Variables

Copy `.env.example` to `.env`, then provide the required secrets and connection string:

| Variable | Description | Default |
|----------|-------------|---------|
| POSTGRES_USER | PostgreSQL user for Compose | required |
| POSTGRES_PASSWORD | PostgreSQL password for Compose | required |
| POSTGRES_DB | PostgreSQL database name for Compose | required |
| DATABASE_URL | API connection string; use the Compose service hostname `postgres` | required |
| JWT_SECRET | Secret for signing JWT tokens | required |
| FRONTEND_URL | Browser origin allowed by the API and Socket.io | http://localhost:3000 |
| NEXT_PUBLIC_API_URL | Browser-reachable API URL, baked into the web build | http://localhost:4000 |

Generate separate random values with `openssl rand -hex 24` for `POSTGRES_PASSWORD` and
`openssl rand -hex 32` for `JWT_SECRET`. Use the same database password in `DATABASE_URL`; the
hexadecimal password is safe to place in the PostgreSQL URL. Set it to
`postgresql://<POSTGRES_USER>:<POSTGRES_PASSWORD>@postgres:5432/<POSTGRES_DB>`. Compose refuses to start while
required values are empty, and the API refuses to start with a JWT secret shorter than 32 characters.

## Quick Start

```bash
# Copy environment template
cp .env.example .env

# Edit .env and set POSTGRES_PASSWORD, DATABASE_URL, and JWT_SECRET

# Start all services
docker compose up --build -d

# Check status
docker compose ps
```

Services will be available at:
- Web: http://localhost:3000
- API: http://localhost:4000
- OCR worker and PostgreSQL are internal Compose services and are not published to the host.

When running the API outside Compose, change the database hostname in `DATABASE_URL` to `localhost` and set `OCR_SERVICE_URL` to the worker's reachable URL.
For deployments, set `NEXT_PUBLIC_API_URL` to the public API URL before building the web image; Next.js embeds this value at build time.
The API image installs from `apps/api/package-lock.json` and applies the checked-in initial Prisma migration before starting.

## Scripts

Install JavaScript dependencies from each app directory:

```bash
(cd apps/api && bun install --frozen-lockfile)
(cd apps/web && bun install --frozen-lockfile)
```

### Web (`apps/web/`)
- `bun run dev` — Start Next.js dev server
- `bun run build` — Build for production
- `bun run start` — Start production server
- `bun run test` — Run Jest unit tests
- `bun run test:e2e` — Run Playwright E2E tests

### API (`apps/api/`)
- `bun run dev` — Start Express with tsx watch
- `bun run build` — TypeScript compile
- `bun run test` — Run Jest unit tests
- `bun run prisma:generate` — Generate Prisma client
- `bun run prisma:migrate` — Run Prisma migrations

### OCR Worker (`services/ocr-worker/`)
- `uvicorn main:app --host 0.0.0.0 --port 8000`

## Global Constraints

- Web-only (responsive desktop + mobile), no native mobile apps
- Single-tenant private community tournament platform
- Self-reported ranks only (no Riot API integration)
- Mandatory human review for all OCR uploads
- Arbitrary team counts with bye handling; odd team counts → auto-league format
- Multiple admins require activity logging and granular permissions
- Phase 1: Auth, Registration, Auto-balancer, Tournament formats
- Phase 2: Map Veto, OCR Worker, Leaderboard/MVP
- Fixed powers of 2 bracket sizes: 4, 8, 16, 32 (bye logic for non-powers-of-2)
- Rank weights: Iron 1=1 through Radiant=25