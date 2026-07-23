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
npm run test:e2e     # E2E tests
npm run test:cov     # Coverage report
npm run lint         # ESLint with auto-fix
npm run format       # Prettier formatting
```

### Frontend (`fe/`)
```bash
npm run dev          # Vite dev server (port 5173)
npm run build        # Type-check + production build
npm run preview      # Preview production build
npm run lint         # ESLint checks
```

## Architecture

### Backend (NestJS Modular)

The API is organized into self-contained feature modules. Each module lives under `src/<feature>/` and contains controllers, services, DTOs, and entities.

**Modules:**
- `AuthModule` — JWT auth, OTP email verification, login/register flows
- `UserModule` — User profiles and queries
- `CategoryModule` — Product categories (seeded on module init)
- `EmailModule` — Nodemailer-based email delivery using Pug templates (`src/templates/`)

The global `ResponseInterceptor`, `HttpExceptionFilter`, and `ValidationPipe` are
registered in `src/main.ts` at bootstrap (not via a module).

**Request lifecycle:**
1. `HttpExceptionFilter` — catches unhandled exceptions globally
2. `ResponseInterceptor` — wraps all responses in a standard envelope
3. `ValidationPipe` — validates DTOs via `class-validator` decorators
4. Route handler → Service → TypeORM entity/repository → PostgreSQL

**Auth flow:** Client POSTs to `/auth/send-otp` → OTP email sent → POSTs to `/auth/register` with OTP → JWT issued. Login via `/auth/login` returns JWT.

**Database:** TypeORM with PostgreSQL. Entities: `User`, `Role`, `Permission` (RBAC), `Category`. `DB_SYNCHRONIZE=true` in dev — schema auto-syncs.

**Config:** All secrets via `@nestjs/config` from `.env`. Key variables: `JWT_SECRET`, `DB_*`, `MAIL_*`.

### Frontend (React + Context API)

No Redux — authentication state lives in `AuthContext` (`src/context/`). The `ProtectedRoute` component wraps routes that require login.

**Page → Component flow:**
- `App.tsx` wraps everything in `AuthProvider` and `BrowserRouter`
- Pages are in `src/pages/` (Home, Login, Register, ReviewDetail, CreateReview)
- Reusable components in `src/components/`, layout in `src/components/layout/`, auth in `src/components/auth/`
- `ProtectedRoute` in `src/components/auth/`

**API calls:** Axios, used directly in `AuthContext` with the JWT set on `axios.defaults` after login. Backend base URL is hardcoded to `http://localhost:3000` (no shared client yet). Only auth is wired to the real API.

**Mock data:** `src/lib/mockData.ts` backs the review/comment UI — creating reviews and posting comments are still stubbed, pending backend endpoints.

## Key Conventions

- **Backend DTOs** use `class-validator` decorators for request validation; `class-transformer` for serialization.
- **Response format** is standardized by `ResponseInterceptor` — success responses are `{ statusCode, status, message, data }`; the error filter adds `timestamp` and `path`.
- **ESLint** is configured with `@typescript-eslint` for both apps. Backend also has Prettier with single quotes and trailing commas.
- **Email templates** are Pug files in `be/src/templates/`.
- **TypeScript paths** — backend uses `compilerOptions.paths` (check `tsconfig.json` if adding absolute imports).

## Status & known debt

Early-stage. See `docs/tech-debt-2026-07-23.md` for the tracked debt inventory
(security hygiene, missing Review/Comment backend, no tests, etc.).
