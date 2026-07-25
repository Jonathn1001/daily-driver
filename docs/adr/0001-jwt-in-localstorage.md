# ADR 0001 — Access token in `localStorage`

**Date:** 2026-07-25 · **Status:** Accepted, with a known trade-off
**Closes:** S8 in `docs/tech-debt-2026-07-23.md`

## Context

The SPA stores the JWT returned by `POST /auth/login` in `localStorage` and
attaches it as a `Bearer` header through the shared Axios client
(`fe/src/lib/api.ts`). The token is the only credential; there is no refresh
token and no server-side session.

The alternative is a `HttpOnly; Secure; SameSite` cookie issued by the backend.

## Decision

Keep `localStorage` for now.

## Consequences

**What this costs.** `localStorage` is readable by any JavaScript running on the
origin, so a single XSS bug is an account takeover: the attacker exfiltrates a
token that stays valid until it expires. A `HttpOnly` cookie is not readable by
script, which turns the same XSS from "steal the credential" into "act inside
the victim's session while the page is open" — worse than nothing, meaningfully
better than a stolen bearer token.

There is also no revocation. Because nothing is stored server-side, a leaked
token cannot be invalidated before `JWT_EXPIRES_IN` elapses. Logging out clears
the browser's copy and nothing else.

**Why accept it anyway.** Cookies bring their own work that is not yet
justified: CSRF protection on every mutating route, `SameSite` and domain
handling once the API and SPA are not both on `localhost`, and a refresh-token
rotation scheme to keep sessions usable with a short-lived access token. The
project has no production deployment, no real users, and no third-party scripts
on the page — which is precisely the XSS surface that makes `localStorage`
dangerous.

**What would reverse this.** Any of: a production deployment with real accounts,
any third-party script or embed on the page, or the first user-generated HTML
that is rendered rather than escaped. Reversing means moving token issuance into
a `Set-Cookie` on the backend, adding CSRF tokens, and dropping the
`localStorage` read from the Axios interceptor — a contained change, since the
interceptor is the only place the token is read.

**Mitigations already in place.** React escapes rendered content by default and
the app renders no raw HTML today; the CORS allowlist limits which origins can
call the API; login is rate limited to 5 attempts a minute.
