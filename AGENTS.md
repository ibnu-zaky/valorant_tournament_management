# AGENTS.md — project context (stable facts only)

> Humans: fill in the "Project map" section once. Loop-specific instructions live in PROMPT.md, not here.

## Project map (EDIT ME)
- Backend: Express + TypeScript (path: `apps/api/`) — test runner: Jest, ORM: Prisma/PostgreSQL, package manager: Bun 1.4.4
- Frontend: Next.js (path: `apps/web/`) — router: App Router, package manager: Bun 1.4.4
- OCR service: FastAPI (path: `services/ocr-worker/`)
- Auth: JWT cookies/tokens; inspect existing middleware and routes before changes
- API contract doc: `docs/` or OpenAPI file if present
- Styling: Tailwind CSS; do not add a new UI library unless a task says so

## How to verify
Run `bash scripts/verify.sh` — it auto-detects lint, typecheck, tests and build for Laravel and Node projects. A change is only "done" when it passes.

## General rules
- Follow existing patterns in the codebase before inventing new ones. Read neighbouring files first.
- Keep changes scoped to the current task. Write down unrelated ideas in PROGRESS.md under "Ideas".
- Check installed versions in `composer.json` / `package.json` before using version-specific APIs. Do not assume the latest framework behaviour.
- Never read, print or commit secrets. Never touch `.env` files (edit `.env.example` when adding a variable).
- Never make a check pass by weakening it: no deleted/skipped tests, no `@ts-ignore`, `eslint-disable`, `phpstan-ignore`.

## Laravel
- Controllers stay thin. Validate in Form Requests. Put business logic in Action/Service classes. Authorize with Policies/Gates.
- JSON APIs return API Resources, with a consistent error shape (validation errors: HTTP 422 `{message, errors}`).
- Never edit an existing migration; add a new one. Migrations must be reversible (`down()`), with indexes and foreign keys.
- Eloquent: eager-load to avoid N+1; explicit `$fillable` (never `$guarded = []`); no raw SQL with string interpolation.
- Use `config()` instead of `env()` outside config files. Slow work goes to queued jobs (idempotent).
- Every endpoint gets Feature tests: happy path, validation failure, unauthorized/forbidden. Use factories and `RefreshDatabase`.
- Format with Pint (`vendor/bin/pint`).

## Next.js
- App Router: Server Components by default. Add `'use client'` only where hooks/events/browser APIs are needed, as deep in the tree as possible.
- Fetch data on the server where possible. Validate all input in Route Handlers / Server Actions (zod or the lib already used) and authorize inside each Server Action.
- Only `NEXT_PUBLIC_*` env vars reach the browser. Never put a secret there.
- Provide `loading` and `error` states for async routes. Use `next/link`, `next/image` and the metadata API.
- TypeScript strict. No `any` unless unavoidable and commented.

## React
- Function components and hooks. Derive state instead of syncing it with effects; use effects only to sync with external systems.
- Stable `key`s (never array index for dynamic lists). Every async UI has loading, empty and error states.
- Accessibility: semantic HTML, labelled inputs, keyboard operable, meaningful `alt`.
- Tests with React Testing Library: query by role/label, test behaviour not implementation, mock the network at the boundary (MSW if present).

## Laravel <-> frontend contract
- Laravel is the source of truth. When an endpoint changes, update backend, frontend types/client and `docs/api.md` in the SAME task.
- All HTTP calls from the frontend go through one API client module. Do not scatter `fetch` calls.
- Mind CORS and Sanctum stateful domains when adding origins.

## Security
- Never disable CSRF, auth middleware or authorization to make a test pass.
- Do not render unescaped user content (`dangerouslySetInnerHTML`, Blade `{!! !!}`) without sanitising.
- Rate-limit auth and other abuse-prone endpoints. Do not log PII or tokens.

## Git
- Conventional commits: `feat(scope): ...`, `fix(scope): ...`, `test(scope): ...`, `refactor(scope): ...`. One task = at least one commit. Never push.
