# Operations

How the store is run once it is deployed: monitoring, error tracking, analytics, Cloudflare, backups and load
testing. Prices and limits were checked on 2026-12-17; confirm them on each vendor's pricing page before relying on
them.

## Services and settings

| Service | What it does | Settings (besides the database) |
|---|---|---|
| `web` | Next.js storefront and admin | `SITE_URL`, `API_INTERNAL_URL`, `SENTRY_DSN`, `SENTRY_ENVIRONMENT`; build args `COVERS_BASE_URL`, `ALLOW_INDEXING`, `NEXT_PUBLIC_SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_ENVIRONMENT` |
| `api` | Fastify API under `/api` | `DATABASE_URL`, `BETTER_AUTH_SECRET`, `SITE_URL`, `TRUST_PROXY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `RESEND_API_KEY`, `EMAIL_FROM` |
| `worker` | Background jobs (pg-boss): cancels bank-transfer orders not paid in 48 hours, every 5 minutes | `DATABASE_URL`, `SENTRY_DSN`, `SENTRY_ENVIRONMENT` |
| `migrate` | Applies Prisma migrations, then exits | `DIRECT_URL` |

Logs: `docker compose logs -f api worker web`. A crashed container restarts on its own (`restart: unless-stopped`).

## Customer email (Resend)

Customers' password reset links are sent through Resend. Until it is set up, the store's Forgot password page says it
can't send reset emails and offers WhatsApp instead; everything else about accounts works.

1. Create a Resend account (free: 3,000 emails a month) and add the store's domain. Add the DNS records it lists
   (SPF, DKIM) in Cloudflare, as DNS only, and wait until Resend shows the domain verified.
2. Create an API key with sending access only, for that domain.
3. Set `RESEND_API_KEY` and `EMAIL_FROM` (like `Readers Planet <hello@readersplanet.pk>`, on the verified domain) for
   the `api` service, then restart it. Both or neither: the API refuses to start with one alone.
4. Check: Forgot password on the store, with your own account's email.

`RESEND_API_URL` exists only for the end-to-end tests (a stand-in); leave it unset. `EMAIL_OUTBOX` (a file instead of
sending) is for local development and is refused in production.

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
- Storage files: book covers, bank receipts and print files in Supabase Storage. The database backups don't include
  them. Create the private `print-files` bucket (like `receipts`) before opening print on demand.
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

## Page speed (Lighthouse)

Budget for catalog pages on mobile (CLAUDE.md): largest paint under 2.5 s, layout shift under 0.1, main thread
blocked under 200 ms, under 1 MB transferred. Measure again on staging, through Cloudflare, from Pakistan, before
launch: the numbers below are local.

**2026-12-17, local.**
- **Method:** Lighthouse 13.6.0, default mobile emulation (simulated slow 4G, 4× CPU slowdown), one run per page,
  headless Chrome for Testing.
- **Setup:** the production build (standalone) with 36 books and a 45–50 KB cover on every edition, served by a local
  file server.
- **HTTP/1.1 vs HTTP/2:** the local server speaks HTTP/1.1; the paint times with HTTP/2 were measured through Caddy
  with TLS, as Cloudflare will serve the site.
- **Caveat:** another project's tests loaded the machine during the later runs, inflating main-thread blocking. The
  blocking figures below come from the first, quiet run.

| Page | Performance | Accessibility | Best practices | Largest paint, HTTP/2 | Layout shift | Main thread blocked | Transferred |
|---|---|---|---|---|---|---|---|
| Home | 93 | 100 | 100 | 1.2 s | 0 | 116–165 ms | 580 KB |
| All books | 90 | 100 | 100 | 2.7 s | 0 | 114 ms | 416 KB |
| Category | 92 | 100 | 100 | 2.5 s | 0 | 118 ms | 311 KB |
| Book | 86 | 100 | 100 | 3.5 s | 0 | 207 ms | 479 KB |
| Search | 93 | 100 | 100 | 2.4 s | 0 | 119 ms | 310 KB |
| Author | 91 | 100 | 100 | 2.5 s | 0 | 114 ms | 406 KB |
| Cart, checkout, delivery, track | 90–98 | 100 | 100 | 0.7–0.8 s | 0 | 114–178 ms | 284–323 KB |

SEO is 63–69 only because every page is `noindex` until launch (`ALLOW_INDEXING`); nothing else is flagged.

**Fixed in this pass:**
- Checkout's layout shift (0.435), and the cart's (0.067): the footer moved when the cart filled in.
- A missing icon (a console 404 on every page).
- The first covers of listing pages loading lazily.

**Still over budget:**
- **A book page that shows Urdu text** downloads the Nastaliq font (161 KB), which costs about 0.6 s of largest paint
  on slow 4G, even when the Urdu text is a link further down (an English book's Urdu translation).
- **Options** (a design decision): load Nastaliq only for Urdu that is in view, or accept the cost for the design
  system's Urdu typeface.
- **Every page** carries about 116 KB of React and Next.js and about 70 KB of the store's own browser code.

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
