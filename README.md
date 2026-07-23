<h1 align="center">🖥️ DailyDriver</h1>

<p align="center">
  <em>Honest, long-term reviews of the tech you actually use every day — including when it breaks.</em>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/backend-NestJS-red?style=for-the-badge" alt="NestJS" />
  <img src="https://img.shields.io/badge/frontend-React%20%2B%20Vite-blue?style=for-the-badge" alt="React + Vite" />
  <img src="https://img.shields.io/badge/db-PostgreSQL-336791?style=for-the-badge" alt="PostgreSQL" />
</p>

---

## What it is

**DailyDriver** is a community platform for reviewing consumer tech — monitors,
keyboards, laptops, phones, headphones and more. Unlike launch-day hype, reviews
carry real ownership data (where bought, purchase date, price, rating) and can be
**updated when the product fails** — so readers see how gear holds up over time,
warts and all.

## Monorepo layout

```
.
├── be/     # NestJS REST API — auth (email-OTP + JWT), users, categories
├── fe/     # React + Vite SPA — feed, review detail, create-review, comments
└── docs/   # Design notes and the tech-debt inventory
```

## Getting started

Each app is self-contained. In two terminals:

```bash
# Backend (http://localhost:3000)
cd be && npm install && npm run start:dev

# Frontend (http://localhost:5173)
cd fe && npm install && npm run dev
```

The backend needs a PostgreSQL database and a `.env` (see the keys referenced in
`be/src/app.module.ts`: `DB_*`, `JWT_SECRET`, `MAIL_*`).

## Status

Early-stage. Auth is wired end-to-end; the review/comment experience is built out
in the UI but still runs on mock data pending the backend endpoints. Tracked work
and known debt live in [`docs/tech-debt-2026-07-23.md`](docs/tech-debt-2026-07-23.md).
