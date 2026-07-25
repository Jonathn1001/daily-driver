# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

DailyDriver is a tech product review platform — a monorepo with two apps:
- `be/` — NestJS REST API
- `fe/` — React + Vite SPA

The angle: honest, long-term reviews from people who actually own the product,
including updates when it breaks (`failureDate` / `failureDetails`).

## Commands

### Backend (`be/`)
```bash
npm run start:dev    # Development server with watch (port 3000)
npm run build        # Compile TypeScript
npm run start:prod   # Run compiled output
npm run test         # Unit tests (Jest)
npm run test:e2e     # E2E tests (needs a reachable Postgres — see below)
npm run test:cov     # Coverage report + threshold gate (70% floor)

npm run migration:generate -- ./src/migrations/<Name>   # diff entities vs DB
npm run migration:run                                   # apply pending
npm run migration:revert                                # roll back the last
npm run lint         # ESLint with auto-fix
npm run format       # Prettier formatting
```

### Frontend (`fe/`)
```bash
npm run dev          # Vite dev server (port 5173)
npm run build        # Type-check + production build
npm run preview      # Preview production build
npm run lint         # ESLint checks
npm test             # Vitest (jsdom + Testing Library), single run
npm run test:watch   # Vitest in watch mode
npm run test:cov     # Coverage + threshold gate (70% floor on tested dirs)
```

### Whole stack in Docker
```bash
# JWT_SECRET has no default on purpose — set it in .env or inline.
JWT_SECRET=... docker compose up -d --build
docker compose run --rm api npm run migration:run:prod   # once, on a fresh volume
```
API on `:3000`, SPA on `:8080`, Postgres on `:5433`, Redis on `:6380` — the
non-standard host ports let this run alongside another database already bound to
5432/6379. `VITE_API_BASE_URL` is inlined by Vite at **build** time, so pointing the
SPA at a different API means rebuilding `web`, not restarting it.

### Pipelines
`verify.yml` holds the bar — lint, type-check and coverage-gated tests for both
apps — and is called by both `ci.yml` (pull requests, main) and `cd.yml`, so it is
defined once. `cd.yml` publishes to GHCR on pushes to main and `v*` tags, only
after Verify passes:

- `ghcr.io/<owner>/daily-driver-api`, `ghcr.io/<owner>/daily-driver-web`
- tagged `latest` + `main` + short SHA on the default branch, and semver on a tag

It authenticates with the built-in `GITHUB_TOKEN`; no secrets to configure.
Set the **`VITE_API_BASE_URL` repository variable** once the API has a public URL —
Vite inlines it at build time, so until then the published SPA points at
`http://localhost:3000`. Nothing deploys the images yet.

### Repo setup (once per clone)
```bash
git config core.hooksPath .githooks   # pre-commit: secret-log guard + staged-file lint
```

### Running the backend E2E suite
`test/*.e2e-spec.ts` boots the whole `AppModule`, so it needs a real database.
Against a disposable one:
```bash
docker run --rm -d --name dd-e2e -e POSTGRES_PASSWORD=devpass \
  -e POSTGRES_DB=daily_driver -p 55434:5432 postgres:17-alpine

cd be
export DB_HOST=127.0.0.1 DB_PORT=55434 DB_USER=postgres \
       DB_PASSWORD=devpass DB_NAME=daily_driver DB_SSL=false \
       JWT_SECRET=test-secret JWT_EXPIRES_IN=1h MAIL_HOST=localhost
npm run migration:run && npm run test:e2e

docker stop dd-e2e
```
`test/setup-e2e.ts` forces `DB_RETRY_ATTEMPTS=0`, so an unreachable database
fails immediately with the driver error instead of retrying for half a minute.
CI does not run this suite — it runs `npm test`.

## Architecture

### Backend (NestJS Modular)

The API is organized into self-contained feature modules. Each module lives under `src/<feature>/` and contains controllers, services, DTOs, and entities.

**Modules:**
- `AuthModule` — JWT auth, OTP email verification, login/register flows
- `UserModule` — User profiles and queries
- `CategoryModule` — Product categories (seeded on module init)
- `ReviewModule` — Reviews plus their comment tree (`ReviewService`, `CommentService`)
- `EmailModule` — Nodemailer-based email delivery using Pug templates (`src/templates/`)

`ValidationPipe`, `ResponseInterceptor`, `HttpExceptionFilter` and `ThrottlerGuard`
are registered in `AppModule` as `APP_PIPE` / `APP_INTERCEPTOR` / `APP_FILTER` /
`APP_GUARD` providers, so a `Test.createTestingModule` app behaves like the running
server. `main.ts` only configures CORS and listens.

**Request lifecycle:**
1. `HttpExceptionFilter` — catches unhandled exceptions globally
2. `ResponseInterceptor` — wraps all responses in a standard envelope
3. `ThrottlerGuard` — per-IP rate limits (60/min default; tighter on auth and writes)
4. `ValidationPipe` — validates DTOs via `class-validator` decorators
5. Route handler → Service → TypeORM entity/repository → PostgreSQL

**Rate limits:** global 60/min. Overrides via `@Throttle` — login 5/min, send-otp 3/h,
register 10/h, `POST /reviews` and `POST /reviews/:id/comments` 20/h.

**Redis is optional.** With `REDIS_URL` set, the OTP store (`src/auth/otp/otp.store.ts`)
and the throttler counters live in Redis — shared across replicas, surviving restarts.
Without it both fall back to process-local implementations and the app logs a warning
at boot. Local development and CI need no Redis.

**Auth flow:** Client POSTs to `/auth/send-otp` → OTP email sent → POSTs to `/auth/register` with OTP → JWT issued. Login via `/auth/login` returns JWT.

**Database:** TypeORM with PostgreSQL. Entities: `User`, `Category`, `Review`,
`Comment`. Schema changes go through migrations in `be/src/migrations/`, generated
from the entities against a live database and applied with `npm run migration:run` —
never automatically on boot. `src/data-source.ts` is the CLI's DataSource; keep its
entity list in step with the factory in `AppModule` or generated diffs will be wrong. There is no RBAC — authorization is "logged in or not" (`JwtAuthGuard`);
the `Role`/`Permission` scaffolding was removed in favour of adding it back with real
requirements when moderation lands. Existing databases keep the orphaned `role`,
`permission`, `user_roles`, `role_permissions` tables and `users.is_admin` until a
migration drops them (or until a dev run with `DB_SYNCHRONIZE=true`).

**Config:** All secrets via `@nestjs/config` from `.env`. Key variables: `JWT_SECRET`,
`DB_*`, `MAIL_*`. Booleans are parsed with `toBool` from `src/config/env.util.ts` —
never `configService.get<boolean>(…)`, which casts rather than parses, making the
string `'false'` truthy.

| Variable | Default | Meaning |
|---|---|---|
| `DB_SYNCHRONIZE` | `false` | Auto-alter schema. Dev only. |
| `DB_LOGGING` | `false` | TypeORM query logging. |
| `DB_SSL` | `false` | Verified TLS to Postgres. **Managed Postgres (Aiven/Neon/Supabase) needs `true`.** |
| `DB_SSL_CA` | unset | Path to a CA PEM, for self-signed servers. |
| `CORS_ORIGINS` | `http://localhost:5173` | Comma-separated browser origin allowlist. |
| `REDIS_URL` | unset | Enables shared OTP + rate-limit state. Required for more than one instance. |

Frontend: `VITE_API_BASE_URL` (default `http://localhost:3000`).

### Frontend (React + Context API)

No Redux — authentication state lives in `AuthContext` (`src/context/`). The `ProtectedRoute` component wraps routes that require login.

**Page → Component flow:**
- `App.tsx` wraps everything in `AuthProvider` and `BrowserRouter`
- Pages are in `src/pages/` (Home, Login, Register, ReviewDetail, CreateReview)
- Reusable components in `src/components/`, layout in `src/components/layout/`, auth in `src/components/auth/`
- `ProtectedRoute` in `src/components/auth/`

**API calls:** One shared Axios instance in `src/lib/api.ts` — base URL from
`VITE_API_BASE_URL`, request interceptor attaching the JWT from `localStorage`.
Response types live in `src/lib/types.ts`, error-message extraction in
`src/lib/http.ts`. Feed, review detail, comments, review creation and categories all
hit the real API; there is no mock data.

## Key Conventions

- **Backend DTOs** use `class-validator` decorators for request validation; `class-transformer` for serialization.
- **Response format** is standardized by `ResponseInterceptor` — success responses are `{ statusCode, status, message, data }`; the error filter adds `timestamp` and `path`. `message` defaults to `Request successful`; set a per-route one with `@ResponseMessage('…')` (`src/common/decorators/`) rather than returning a `message` field inside the payload.
- **Backend TypeScript** runs full `strict` (with `strictPropertyInitialization` off, which TypeORM entity fields require). Don't reach for `any` — mocks in specs are typed via `as User` / `as CreateReviewDto` on a minimal literal.
- **ESLint** is configured with `@typescript-eslint` for both apps. Backend also has Prettier with single quotes and trailing commas.
- **Email templates** are Pug files in `be/src/templates/`.
- **Frontend tests** are Vitest + Testing Library, colocated as `*.test.ts(x)`; setup in `src/test/setup.ts`. Mock `src/lib/api` rather than axios itself — Axios' overloaded types defeat `vi.mocked`, so cast the module to `{ get: Mock }`.
- **Render pages with `renderWithProviders`** (`src/test/render.tsx`) — pages reach for `useAuth` through the shared layout, so rendering one bare throws. `MainSidebar` also fetches `/categories` itself: a page-level mock must answer that URL with an array, or the sidebar throws and unmounts the tree.
- **TypeScript paths** — backend uses `compilerOptions.paths` (check `tsconfig.json` if adding absolute imports).

## Status & known debt

See `docs/tech-debt-2026-07-23.md` for the inventory and its progress log — every
item from the 2026-07-23 audit is now closed. Accepted trade-offs are recorded as
ADRs in `docs/adr/` (currently: the JWT lives in `localStorage`).

Known gaps that were never part of that audit: images are published to GHCR but
nothing deploys them — there is no host, so no deploy job exists. The E2E suite is
not run by CI either; it needs a live database (see "Running the backend E2E suite").
