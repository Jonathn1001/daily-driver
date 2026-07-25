# Security hardening — design

**Date:** 2026-07-25 · **Branch:** `fix/security-hardening` · **Scope:** `be/`
**Closes debt:** S4, S5, S6, S7, A5, C2, C9, part of S3 and C4
(see `docs/tech-debt-2026-07-23.md`)

## 1. Problem

The backend ships six config- and abuse-surface defects: the ORM can auto-alter a
production schema, the database connection skips TLS verification, CORS accepts every
origin, no endpoint is rate limited, and the OTP flow allows unlimited guesses. Two
maintainability items (`register.dto..ts`, a wildcard dependency) ride along because
they touch the same files.

### 1.1 The latent bug under S6

`configService.get<boolean>('DB_SYNCHRONIZE')` does **not** coerce. `@nestjs/config`
returns environment values as strings, so `DB_SYNCHRONIZE=false` yields `'false'` — a
truthy string. The generic parameter is a cast, not a parser.

```ts
synchronize: configService.get<boolean>('DB_SYNCHRONIZE') ?? true,  // 'false' → true
```

Changing the `??` fallback to `false` therefore fixes nothing on its own: any value at
all still enables `synchronize`. The fix must parse. `DB_LOGGING` has the same defect.

## 2. Design

### 2.1 `src/config/env.util.ts` (new)

Two pure functions, no Nest dependency, unit-tested:

- `toBool(value: unknown, fallback: boolean): boolean` — `'true' | '1' | 'yes' | 'on'`
  (case-insensitive, trimmed) → `true`; `'false' | '0' | 'no' | 'off' | ''` → `false`;
  real booleans pass through; `undefined`/`null`/unrecognized → `fallback`.
- `toList(value: unknown, fallback: string[]): string[]` — splits on `,`, trims,
  drops empties; empty result → `fallback`.

Unrecognized strings fall back rather than throw: a typo in `DB_SYNCHRONIZE` must not
resolve to "alter the schema", and the fallback is the safe value.

### 2.2 Database configuration (S5, S6)

```ts
synchronize: toBool(cfg.get('DB_SYNCHRONIZE'), false),
logging:     toBool(cfg.get('DB_LOGGING'), false),
ssl: toBool(cfg.get('DB_SSL'), false)
  ? { rejectUnauthorized: true, ca: caPath ? readFileSync(caPath, 'utf8') : undefined }
  : false,
```

`DB_SSL` defaults to `false`, which matches the local Docker Postgres (no TLS). Hosted
Postgres sets `DB_SSL=true` and gets real certificate verification — the opposite of
today's `rejectUnauthorized: false`. `DB_SSL_CA` is an optional path to a CA PEM for
self-signed servers, read once at bootstrap; a missing file throws at startup, which is
the correct failure mode for a security control.

### 2.3 CORS allowlist (S7)

```ts
app.enableCors({
  origin: toList(cfg.get('CORS_ORIGINS'), ['http://localhost:5173']),
  credentials: false,
});
```

`credentials: false` because the SPA sends the JWT in an `Authorization` header, not a
cookie. The default keeps the Vite dev server working with no `.env` change.

### 2.4 Global providers (A5)

`ValidationPipe`, `ResponseInterceptor` and `HttpExceptionFilter` move out of
`main.ts` bootstrap into `AppModule` as `APP_PIPE` / `APP_INTERCEPTOR` / `APP_FILTER`
providers. `APP_GUARD` (throttler) must live there anyway, and a test built by
`Test.createTestingModule` currently gets none of these — it exercises a different app
than production. `main.ts` retains only CORS and `listen`.

Consequence: `test/app.e2e-spec.ts` asserts a bare `'Hello World!'` body. Once the
interceptor is a provider the response is the standard envelope, so that assertion
must move to `body.data`.

### 2.5 Rate limiting (S4)

`@nestjs/throttler@^6.5.0` (peer range covers `@nestjs/common` ^11). One unnamed
throttler as the global default, registered via `APP_GUARD`; TTLs are milliseconds in
v6.

| Scope | Limit | Window | Rationale |
|---|---|---|---|
| global (default) | 60 | 60 s | Baseline per-IP ceiling |
| `POST /auth/login` | 5 | 60 s | Brute-force resistance |
| `POST /auth/send-otp` | 3 | 1 h | Email-bomb + SMTP cost |
| `POST /auth/register` | 10 | 1 h | OTP guessing, second line after §2.6 |
| `POST /reviews` | 20 | 1 h | Spam |
| `POST /reviews/:id/comments` | 20 | 1 h | Spam |

Per-route overrides use `@Throttle({ default: { limit, ttl } })` — the key must match
the throttler's name, and an unnamed throttler is named `default`.

Tracking is per-IP through the built-in tracker. Storage is the in-memory default:
correct for one instance, wrong for many. That constraint is identical to the OTP
store's and lifts in the same slice (S3 → Redis).

### 2.6 OTP attempt cap (partial S3)

The stored record gains `attempts`. A wrong OTP increments it; on the 5th failure the
entry is deleted and the caller must request a new OTP. The error message stays generic
("Invalid OTP.") until the cap trips, so it does not leak how many guesses remain.

Expired entries are swept at the top of `sendRegistrationOtp` rather than on a timer:
no interval to leak, no open handle to hang the test process.

The map remains process-local — full S3 (Redis + TTL) is a later slice.

### 2.7 Log hygiene (C4)

`login()` logs `[User->login] attempt for "${username}"`. The login field accepts an
email, so this can write PII to logs, which `.claude/rules/sensitive-logging.md`
forbids. The line is removed; failed logins are already observable as 401s and now as
429s.

### 2.8 Chores

- `register.dto..ts` → `register.dto.ts` via `git mv`, plus the two importing files
  (`auth.service.ts`, `auth.controller.ts`) (C2).
- `@nestjs/mapped-types: "*"` → `^2.1.1`, the installed version (C9).

## 3. Testing

TDD, red before green.

| Test | Covers |
|---|---|
| `src/config/env.util.spec.ts` | `toBool` truthy/falsy/passthrough/fallback, `toList` split+trim+fallback |
| `src/auth/auth.service.spec.ts` | OTP valid, expired, wrong, 5-attempt cap, single use; duplicate register → 409; inactive/bad login → 401 |
| `src/auth/auth.controller.spec.ts` | Guard + `@Throttle` wiring: login 6th → 429, send-otp 4th → 429, register 11th → 429 |
| `test/app.e2e-spec.ts` | envelope shape after A5 |

Every one of these runs under `npm test`, so CI covers them. They mock the `User`
repository, `EmailService`, `JwtService` and `AuthService` — no database is required.
The rate-limit spec builds a real Nest application over the real `AuthController` with
`ThrottlerGuard` registered as `APP_GUARD`, so it exercises the actual decorators
rather than a re-declaration of the limits.

Both Jest configs gain `moduleNameMapper` for `^src/(.*)$`; several files import
through the `src/` root, which `tsc` resolves but Jest previously did not — that is
why no service outside `review/` had a spec.

`test/app.e2e-spec.ts` boots the whole `AppModule` and therefore needs a reachable
Postgres. It could not be run for this change: the host in `.env`
(`pg-trybuy-…aivencloud.com`) no longer resolves. That is pre-existing and independent
of this slice; CI runs `npm test`, not `test:e2e`.

## 4. New environment variables

Documented here and in `CLAUDE.md`; no `.env.example` is committed (repo policy keeps
env files local).

| Variable | Default | Meaning |
|---|---|---|
| `DB_SYNCHRONIZE` | `false` | Auto-alter schema. Never `true` in production. |
| `DB_LOGGING` | `false` | TypeORM query logging. |
| `DB_SSL` | `false` | Enable verified TLS to Postgres. |
| `DB_SSL_CA` | unset | Path to a CA PEM for self-signed servers. |
| `CORS_ORIGINS` | `http://localhost:5173` | Comma-separated browser origin allowlist. |

Two behaviour changes to flag:

1. A deployment that relied on the old implicit `synchronize: true` stops
   auto-migrating. That is the point of S6; the schema is created by
   `DB_SYNCHRONIZE=true` on a dev box or, later, by migrations.
2. The old code always negotiated TLS (unverified). `DB_SSL` now defaults to off, so a
   **managed Postgres that requires TLS — Aiven, Neon, Supabase, Render — needs
   `DB_SSL=true` added to `.env`**, or the connection is refused. Local Docker
   Postgres needs no change.

## 5. Out of scope

S3 (Redis-backed OTP + throttler storage), S8 (JWT in `localStorage`), A3 (RBAC),
C3 (interceptor message), C5 (tsconfig strictness), C6 (`any` casts), C8 (non-atomic
register), T1 (frontend tests), DB migrations.

## 6. Task list

1. `env.util.ts` + spec (RED → GREEN).
2. OTP attempt cap + `auth.service.spec.ts` (RED → GREEN).
3. `app.module.ts`: parsed DB config, TLS, `APP_*` providers, `ThrottlerModule`.
4. `main.ts`: CORS allowlist; drop the moved globals.
5. `@Throttle` decorators on auth, review and comment routes.
6. e2e updates: envelope assertion, throttle spec.
7. Chores: DTO rename, dependency pin, remove the login log.
8. `npm run lint && npm run build && npm test`, then commit.
