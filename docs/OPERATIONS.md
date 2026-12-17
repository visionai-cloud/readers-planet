# Operations

How the store is run once it is deployed: monitoring, error tracking, analytics, Cloudflare, backups and load
testing. Prices and limits were checked on 2026-12-17; confirm them on each vendor's pricing page before relying on
them.

## Services and settings

| Service | What it does | Settings (besides the database) |
|---|---|---|
| `web` | Next.js storefront and admin | `SITE_URL`, `API_INTERNAL_URL`, `SENTRY_DSN`, `SENTRY_ENVIRONMENT`; build args `COVERS_BASE_URL`, `ALLOW_INDEXING`, `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_ENVIRONMENT` |
| `api` | Fastify API under `/api` | `DATABASE_URL`, `BETTER_AUTH_SECRET`, `SITE_URL`, `TRUST_PROXY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SENTRY_DSN`, `SENTRY_ENVIRONMENT` |
| `worker` | Background jobs (pg-boss): cancels bank-transfer orders not paid in 48 hours, every 5 minutes | `DATABASE_URL`, `SENTRY_DSN`, `SENTRY_ENVIRONMENT` |
| `migrate` | Applies Prisma migrations, then exits | `DIRECT_URL` |

Logs: `docker compose logs -f api worker web`. A crashed container restarts on its own (`restart: unless-stopped`).

## Error tracking (Sentry)

- **Plan:** Sentry's free Developer plan (5,000 errors a month, one user). When the month's errors run out, Sentry
  stops recording until the next month. The Team plan (about $26–29 a month) raises that.
- **Set-up:**
  1. Create one Sentry project for the store.
  2. Copy its DSN into `SENTRY_DSN` for `api`, `worker` and `web`, and into the web build's `NEXT_PUBLIC_SENTRY_DSN`.
  3. Set `SENTRY_ENVIRONMENT` to `production` or `staging`.
  4. Each report carries a `service` tag (`api`, `worker`) or comes from the browser; API errors carry their `route`,
     worker errors their `job`.
- **What is sent:** errors only.
  - No performance tracing and no session replays.
  - Nothing about customers: no IP addresses, cookies, request bodies or query strings (order links carry a
    secret), and no variable values from stack frames.
  - `scrubEvent` (`@rp/shared/telemetry`) strips the same again from every report.
- **Browser cost:** the browser loads about 30 KB (gzipped) of Sentry after the page has started, and only when
  `NEXT_PUBLIC_SENTRY_DSN` was set at build time. Without it, the store ships no Sentry code.
- **Inbound filters:** in the project's settings, turn on the filters for web crawlers and browser extensions.
- **Alerts:** set an alert to email on each new issue.
- **Readable browser stack traces:** these need source maps uploaded at build time (`withSentryConfig` and a Sentry
  auth token in CI). Not set up yet.

## Uptime monitoring (UptimeRobot, free plan)

The free plan has 50 monitors with 5-minute checks, and UptimeRobot's help centre says commercial use is allowed.
Add these monitors:

| Monitor | URL | Check |
|---|---|---|
| Store | `https://<domain>/` | Keyword `Readers Planet` |
| API and database | `https://<domain>/api/health` | Keyword `"status":"ok"` (it answers 503 when the database is unreachable) |
| A book page | `https://<domain>/books/<a real book>` | HTTP 200 |

Alerts go to the owner's email and phone app.

The worker has no address to check. A crash restarts it, and a failing job is reported to Sentry and logged.

## Analytics (Cloudflare Web Analytics, free)

1. In Cloudflare, open Web Analytics and add the site with **automatic setup**. That works for sites proxied through
   Cloudflare.
2. Cloudflare then adds its own small script to the pages, so the code needs no change.

It counts visits without cookies and without fingerprinting, with no traffic cap. If the store later sets a
Content-Security-Policy, it must allow `static.cloudflareinsights.com` and `cloudflareinsights.com`.

## Cloudflare (free plan)

- **DNS:** every record for the store is proxied (orange cloud). SSL/TLS mode is **Full (strict)**, with a Cloudflare
  origin certificate on Caddy. The VPS firewall accepts ports 80 and 443 only from Cloudflare's IP ranges.
- **Caching:**
  - `/_next/static/*` is cached by default (immutable file names).
  - Don't add page caching for `/cart`, `/checkout`, `/orders/*`, `/track`, `/admin/*` or `/api/*`.
  - The API marks its own answers (`no-store`, or `public, max-age=60` for the catalog).
- **Rate limiting:** the free plan has **one** rule, which counts by IP over 10 seconds. Use it for writes:
  - Expression: `http.request.method eq "POST" and starts_with(http.request.uri.path, "/api/")`
  - More than 20 requests in 10 seconds: **Block** for 10 seconds.

  The API already limits what matters on its own: sign-in, orders per phone and per address, order tracking, and
  receipts. This rule takes floods off the server first.
- **Bot Fight Mode:** leave it off until the JazzCash and Easypaisa callbacks exist. Then make sure
  `/api/v1/payments/*/callback` is never challenged, since the gateways can't solve a challenge.

## Backups

| What | How | Kept | Cost |
|---|---|---|---|
| Database (Supabase) | Daily backups on the **Pro** plan; restore from the Supabase dashboard | 7 days | Supabase Pro, $25 a month (the Free plan has no backups and pauses idle projects) |
| Database, off Supabase | `infra/backup/db-backup.sh`, nightly on the VPS | 14 days | Disk only |
| VPS | The hosting provider's automatic backups or snapshots | Per provider | Often about 20% of the server's price |

**Not yet covered:**
- Storage files: book covers and bank receipts in Supabase Storage. The database backups don't include them.
- Receipts are payment records. Copying the `receipts` bucket off Supabase comes with the deploy work.

**Nightly copy:** cron on the VPS, at 03:00 Pakistan time, using the Postgres 17 image (which has `pg_dump`):

```cron
0 22 * * * docker run --rm --network host -v /opt/readers-planet/infra/backup:/scripts:ro -v /var/backups/readers-planet:/out -e DATABASE_URL -e BACKUP_DIR=/out postgres:17.12-alpine sh /scripts/db-backup.sh
```

(22:00 UTC is 03:00 in Pakistan. `DATABASE_URL` comes from cron's environment and must be a session or direct
connection.)

**Restore** a copy into an empty Postgres 17 database:

```sh
pg_restore --no-owner --no-privileges --clean --if-exists --exit-on-error \
  --dbname="postgresql://…/readers_planet" readers-planet-<time>.dump
```

**Tested on 2026-12-17:** a local backup was restored into a fresh database. It matched the source in orders, books,
all 82 indexes, the search functions, the pg_trgm extension and the migration history.

## Load testing

`loadtest/catalog.js` is a k6 script.
- **What it simulates:** shoppers browsing the home page, the book list, a category, a book and a search, ramping up
  to `PEAK` at once (default 150).
- **Target:** 100,000 shoppers a month is about 3,300 a day, so a busy hour has a few hundred browsing at once.
- **Pass thresholds:** 95% of pages within 800 ms of server time, 95% of API calls within 300 ms, under 1% errors.

Run it from Pakistan against **staging**, never production:

```sh
k6 run -e BASE_URL=https://staging.<domain> loadtest/catalog.js
```

Record each run below.

| Date | Target | From | Peak | p95 page | p95 API | Errors | Notes |
|---|---|---|---|---|---|---|---|
| | | | | | | | Not run yet: needs the staging server |
