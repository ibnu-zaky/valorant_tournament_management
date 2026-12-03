# Valorant Tournament Manager

A self-hosted monorepo for managing Valorant tournaments. Built with Next.js (App Router), Express API, Python OCR worker, and PostgreSQL.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Web   | Next.js 14 (App Router), TypeScript, Tailwind CSS |
| API   | Express, TypeScript, Socket.io, Prisma |
| OCR   | FastAPI, OpenCV, RapidOCR |
| DB    | PostgreSQL 15 |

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

Copy `.env.example` to `.env` and adjust values:

| Variable | Description | Default |
|----------|-------------|---------|
| DATABASE_URL | PostgreSQL connection string | postgresql://postgres:postgres@localhost:5432/valorant_tourney |
| JWT_SECRET | Secret for signing JWT tokens | change_me |
| OCR_SERVICE_URL | URL of the OCR worker service | http://ocr-worker:8000 |
| PORT | Web app port | 3000 |
| API_PORT | API server port | 4000 |

## Quick Start

```bash
# Copy environment template
cp .env.example .env

# Start all services
docker-compose up -d

# Check status
docker-compose ps
```

Services will be available at:
- Web: http://localhost:3000
- API: http://localhost:4000
- OCR Worker: http://localhost:8000
- PostgreSQL: localhost:5432

## Scripts

### Web (`apps/web/`)
- `npm run dev` — Start Next.js dev server
- `npm run build` — Build for production
- `npm start` — Start production server
- `npm test` — Run Jest unit tests
- `npm test:e2e` — Run Playwright E2E tests

### API (`apps/api/`)
- `npm run dev` — Start Express with tsx watch
- `npm run build` — TypeScript compile
- `npm test` — Run Jest unit tests
- `npm run prisma:generate` — Generate Prisma client
- `npm run prisma:migrate` — Run Prisma migrations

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