# Uptime Desk

Watches websites and APIs, records how fast they answer, opens an incident when one goes down and
shows it all on a public status page.

**Stack:** Node.js 26, TypeScript, Fastify, PostgreSQL 18, React 19, Vite, Docker, Prometheus,
Vitest, Playwright, GitHub Actions.

## What it does

- Checks each site on its own schedule (every 30 seconds to 1 hour) and saves the result and response time
- Opens an incident after three failures in a row, and resolves it on the first success
- Shows current status, 24-hour uptime, average response, the last 40 checks and recent incidents
- Lets an admin add, pause, check and remove services with a token; visitors can only read
- Exposes `/healthz` for Docker and `/metrics` for Prometheus, with two alert rules

## How it works

```mermaid
flowchart LR
  S[Scheduler<br>every second] -->|claims due monitors| DB[(PostgreSQL)]
  S -->|HTTP request| W[Watched sites]
  S -->|saves result, opens or resolves incident| DB
  P[React status page] -->|GET /api/status every 10 s| A[Fastify API]
  A --> DB
  M[Prometheus] -->|GET /metrics| A
```

The scheduler and the API run in one Node.js process.

| File | Job |
|---|---|
| `src/server/scheduler.ts` | Runs due checks every second and stops cleanly on shutdown |
| `src/server/checker.ts` | Requests one URL and turns every failure into a readable reason |
| `src/server/incidents.ts` | Decides when an incident opens or resolves (plain function, no database) |
| `src/server/monitors.ts` | All the SQL |
| `src/server/app.ts` | HTTP routes, input validation and the admin check |
| `src/web/` | The status page |

## Run it

Needs Docker, plus Node.js 24 or later for development.

```bash
cp .env.example .env        # then set ADMIN_TOKEN
docker compose up -d --build
docker compose exec app node src/server/seed.ts    # optional: two example sites
```

Open http://localhost:3200. Add `--profile monitoring` to also start Prometheus on http://localhost:9095.

For development, with live reload on http://localhost:5180:

```bash
npm ci
npm run dev:db
npm run dev:server          # in one terminal
npm run dev:web             # in another
```

## Test it

```bash
npm run typecheck
npm test                    # unit and API tests, against a real PostgreSQL test database
npm run e2e                 # Playwright, desktop and mobile sizes
```

## Look after it

- `scripts/doctor.sh` checks the app, database and disk, and counts recent errors. It exits with 1 on a failure.
- `scripts/backup.sh [days]` backs up the database, checks the file is readable and removes old backups.

## Limits, and what I'd do next

- It checks from one place, so a network problem on its own server looks like an outage everywhere.
- Incidents appear on the page, but nobody is emailed yet.
- One shared admin token suits one person. A team would need accounts.
- Admins can watch any http(s) address the server can reach, including internal ones. Keep the token private.
