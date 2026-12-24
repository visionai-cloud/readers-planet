# Readers Planet — Architecture

Status: **Accepted** (2026-12-14). Changes to this document go through a PR like any other change.

## 1. Context

Readers Planet is an online bookstore for customers in Pakistan.

- **Payments:** cash on delivery (COD) is the main method. JazzCash and Easypaisa wallets and manual
  bank transfer are also offered. All prices are in PKR.
- **Language:** the UI is in English only. Book titles may be in Urdu.

Scope for v1:
- one store, not a marketplace
- new books only
- guest checkout allowed
- courier booked by hand from the admin panel

## 2. Decisions

| Area | Decision | Reason |
|---|---|---|
| Hosting | One VPS running Docker Compose, with Cloudflare (free plan) in front | Lowest cost for this traffic level. Vercel Hobby doesn't allow commercial use, and Pro is $20 per team member per month. |
| Frontend | Next.js (App Router), `output: "standalone"` | Pre-built (ISR) catalog pages for SEO and speed. Can move to Vercel later with no code changes. |
| API | Fastify (TypeScript) | Typed, fast, with built-in schema validation. Owns all business logic. |
| Database | Supabase Postgres via Prisma | Managed backups. Storage for covers and receipts. Prisma gives typed queries and migrations. |
| Jobs | pg-boss (runs on Postgres) | No Redis to operate. |
| Search | Postgres full-text search + `pg_trgm` | Good enough for the catalog size. Meilisearch only if needed later. |
| Auth | Better Auth inside the API, with a cookie session. Staff sign in with email, password **and an authenticator-app code (required)**; no public sign-up. Customers have a separate instance (`/api/account/auth`): open sign-up with email and password, 30-day sessions, reset by email | Same-domain cookies, Prisma adapter, admin role. 2FA decided 15 Dec 2026: admin accounts edit prices and, later, orders and payments. Customer accounts with email and password decided 18 Dec 2026 (the design's phone code waits for an SMS or WhatsApp provider); each sign-in refuses the other's accounts. |
| Email | Resend | Password resets now (its HTTP API, no SDK); order confirmation and shipped/tracking emails later. |
| Payments in v1 | Cash on delivery, JazzCash, Easypaisa, bank transfer. **No card gateway**; bank card offers stay hidden until there is a gateway (e.g. Safepay or PayFast) and offers agreed with banks. | Decided 15 Dec 2026. Faster launch, fewer integrations; card offers depend on bank deals the client doesn't have yet. |
| Print on demand | **Paid in full before printing**, by JazzCash, Easypaisa or bank transfer. No cash on delivery for print orders. | Decided 15 Dec 2026. Custom prints can't be resold if a parcel is refused; full payment is the simplest to build and run. |

## 3. System overview

```
Customer browser
   │  HTTPS
   ▼
Cloudflare ── DNS, CDN cache for static files and images, DDoS protection, TLS to visitors
   │  HTTPS (Cloudflare origin certificate, SSL mode "Full (strict)")
   ▼
VPS (Ubuntu, 2 vCPU / 4 GB, Docker Compose, same region as Supabase)
   ├─ caddy    domain.pk/*      → web
   │           domain.pk/api/*  → api
   ├─ web      Next.js: storefront + /admin
   ├─ api      Fastify + Prisma, REST under /api/v1/*
   └─ worker   pg-boss jobs: emails, payment reconcile, stock release
   │
   ▼
Supabase ── Postgres (data + job queue) · Storage (covers: public, receipts: private)

External: JazzCash, Easypaisa (hosted checkout + callbacks), Resend,
couriers later (PostEx / Leopards / TCS)
```

### How the pieces fit
- **Same domain for the site and the API.** The browser calls `/api/...` directly. Auth uses
  first-party cookies, with no CORS setup.
- **Next.js server components call the API over the internal Docker network**
  (`http://api:4000`). Only `api` and `worker` talk to the database.
- **Page refresh after admin edits.** ISR uses the Next.js on-disk cache, which is enough for one
  instance. When an admin changes catalog data, the API calls the web app's revalidate endpoint over
  the internal network, protected by a shared secret.
- **Cloudflare caching:**
  - Cached: `/_next/static/*` and images.
  - Never cached: cart, checkout, account, admin, or anything under `/api`.
  - Payment callback routes are excluded from Cloudflare's bot/WAF challenges, so gateway callbacks
    are never blocked.
- **Network access:**
  - The VPS firewall accepts ports 80/443 only from Cloudflare's IP ranges, plus SSH for admins.
  - `api`/`worker` are long-running, so they connect through Supabase's **session pooler** (port 5432,
    IPv4) as `DATABASE_URL`, each with a small app-side pool (`DB_POOL_MAX`, default 10). The transaction
    pooler (6543) is for serverless clients and isn't used. The instance allows 60 connections in total.
  - Migrations use `DIRECT_URL`: the direct connection (IPv6), or the session pooler from IPv4-only hosts.
- **Region:** the VPS and Supabase are in the same region, Mumbai (`ap-south-1`) or Singapore.
  Measure ping from Lahore/Karachi before choosing.

### Reliability

Running it (monitoring, error tracking, analytics, Cloudflare rules, backups, load tests): `docs/OPERATIONS.md`.
The VPS is a single point of failure. Mitigations:
- Docker restart policies bring crashed containers back.
- External uptime checks alert us when the site goes down.
- Daily VPS snapshots.
- Supabase backups, with PITR if the budget allows.
- Cloudflare keeps serving cached pages during short outages.

## 4. Repository layout

pnpm workspaces + Turborepo:

```
apps/web          Next.js — storefront routes, (admin)/admin/* routes, typed API client
apps/api          Fastify — routes/, services/, plugins/ (auth, prisma, errors), worker.ts
packages/db       prisma/schema.prisma, migrations, seed, exported PrismaClient
packages/shared   zod schemas and DTO types shared by web and api; money/pricing helpers
infra/            docker-compose (prod + staging), Caddyfile, deploy script, firewall setup
.github/workflows ci.yml (lint, typecheck, test), deploy.yml (build images → GHCR → SSH pull + up)
```

Docker images are built in GitHub Actions, never on the VPS, because a Next.js build can run a
4 GB server out of memory.

## 5. Data model

The Prisma schema is `packages/db/prisma/schema.prisma`; this section is the summary. Rules Prisma can't
express (CHECK constraints, partial unique indexes, row-level security) are in the migration SQL and
covered by `packages/db/test/`.

- **Catalog (work and editions):**
  - `Work`: the book as a creative work (title, Urdu title, original language, description, slug).
    A translation is its own `Work`, linked to the original by `originalWorkId` and `relationType`.
  - `Edition`: one sellable printing of a work: ISBN-13, format, language, publisher, supplier, pages,
    size, price and sale price, stock, cover. `supply` says what happens at zero stock (out of stock
    with notify-me, on order with `etaDays`, pre-order with `releaseDate`, out of print). One default
    edition per work. Look inside: `SamplePage` (an edition's sample page images, in the public covers bucket, in
    order, with an optional caption; up to 20) and `Edition.videoUrl` (a flip-through video on YouTube, shown from
    youtube-nocookie.com only when a shopper presses Play).
  - `Contributor` (authors, translators…; a photo and a line under their name for their page) with
    `WorkContributor` and `EditionContributor` roles; `Publisher`; `Series` with `SeriesWork` reading order.
  - `Supplier` (staff only, never on the store): where the shop buys an edition, with how to reach them; a new
    edition names one. A supplier can be a publisher (`publisherId`, one each). Names are unique whatever their case.
  - `Category` tree (`parentId`, materialized `path`, `depth`); `WorkCategory` cross-lists a work in
    several categories with exactly one primary, which drives the breadcrumb and canonical URL.
- **Reviews:** `Review` (customer × work, unique): stars, title and words, from a delivered order (`orderId`,
  `editionId`); `PENDING` until staff publish or reject it, and again after any change; the shop's `reply`.
- **Alerts:** `Alert` (customer × back in stock or price drop of an edition, or new books by an author): sent by hand
  for now; `notifiedAt` records it (one-off kinds are then done; following an author carries on).
- **Customers:** `User` (role `CUSTOMER` | `ADMIN`, phone in E.164), `PrepayRule` (staff's prepay choice for one
  phone number, over the 2-refusal rule below), `Address` (at most one default each) and `WishlistItem` (customer × work). An order placed
  while signed in has the customer's `userId` and shows in their account; guests still track by number and phone.
- **Sign-in (Better Auth):** `Session`, `Account` (the scrypt password hash), `Verification`, `TwoFactor` (the
  authenticator secret and backup codes, encrypted) and `RateLimit`. Staff accounts are created with
  `pnpm --filter @rp/api create-staff` (on a server: `node dist/scripts/create-staff.mjs` in the API container);
  admin routes require the authenticator app set up, and a session that entered its code.
  - **VPS step:** behind Cloudflare, Caddy must set the client address from `CF-Connecting-IP` (trusting Cloudflare's
    ranges) and the API's `TRUST_PROXY` must cover Caddy; otherwise sign-in rate limits key on Cloudflare's edge
    address and one attacker can lock out staff sharing it.
  Guest orders keep contact and delivery details on the `Order` itself.
- **Orders:** `Order` (number from 10001, shown as `RP-10001`; subtotal, shipping, discount and total,
  with total = subtotal + shipping − discount enforced), `OrderItem` (title, format, ISBN and price
  copied at purchase), `OrderEvent` (audit trail).
- **Payments:** `Payment` per attempt (method `COD | JAZZCASH | EASYPAISA | BANK_TRANSFER`, status,
  provider reference unique per method so a repeated callback can't pay twice, raw payload, receipt).
- **Delivery and discounts:** `ShippingZone` (cities, first-kg and extra-kg fees, free-over threshold,
  COD allowed, delivery days), `Shipment` (courier, tracking number, status, COD amount; order items
  point at the shipment that carries them), `Coupon` (percent, fixed or free delivery; minimum order, days, uses in
  all and per phone number, counted from the orders that used it and weren't cancelled; optionally one category and
  those below it). One code per order (`Order.couponId`, `discountPaisa`).

**Money is stored as integer paisa everywhere.** No floats.

### Order statuses

An order has three independent statuses:

| Status | Values |
|---|---|
| Order | `PENDING_CONFIRMATION` → `CONFIRMED` → `COMPLETED`, or `CANCELLED` |
| Payment | `UNPAID` → `AWAITING_VERIFICATION` (bank receipt uploaded) → `PAID`; `PARTIALLY_REFUNDED`, `REFUNDED` |
| Fulfilment | `UNFULFILLED` → `PARTIALLY_SHIPPED` → `SHIPPED` → `DELIVERED`, or `RETURNED_TO_ORIGIN` |

- A COD order can't be booked with a courier until it is `CONFIRMED`; a prepaid order can't be booked
  until it is `PAID`. COD payment becomes `PAID` when the courier remits the cash.
- Stock is held when the order is created.
- A parcel the courier brings back (refused at the door, not home) is marked returned by staff: the order is
  `CANCELLED` with fulfilment `RETURNED_TO_ORIGIN`, and its copies go back on the shelf. A phone number with 2 or more
  returned parcels must pay first: checkout refuses cash on delivery for it (`409 PREPAY_REQUIRED`). Staff can put any
  number on prepay, or lift it; a lift covers the refusals seen then, and another parcel coming back puts the number on
  prepay again (`PrepayRule`, `prepayRequired`).
- Cancelling an order puts back the copies it took from the shelf (`OrderItem.stockTaken`), once.
- A bank-transfer order must be paid within 48 hours (`Order.payBy`; a rejected receipt gives 48 hours from the
  rejection). The worker (pg-boss, every 5 minutes) cancels orders still `UNPAID` after that and puts their stock back.
  An order whose receipt is waiting to be checked never expires. pg-boss keeps its own tables in the `pgboss` schema,
  which it creates and migrates on start; Prisma owns `public`.

## 6. Key flows

- **Browse and search:**
  - Category, book and author pages are pre-built (ISR).
  - Search goes through `GET /api/v1/search`.
  - Covers come from Supabase Storage through `next/image`.
- **Cart:** kept in the browser (localStorage). The API re-checks prices and stock at checkout,
  so a stale cart can never undercharge.
- **Checkout:**
  1. The customer enters an address and phone (`03xx-xxxxxxx`).
  2. The shipping fee is calculated by city.
  3. The customer chooses a payment method.
  4. `POST /api/v1/orders` creates the order and holds the stock inside one transaction.
- **COD:** the order starts as `PENDING_CONFIRMATION`. Admin confirms with the customer by phone or
  WhatsApp before dispatch, to cut down on fake orders.
- **JazzCash / Easypaisa (hosted checkout):**
  1. The API builds a signed request (JazzCash: HMAC-SHA256 `pp_SecureHash`; Easypaisa: hashed
     request).
  2. The browser submits it to the gateway.
  3. The gateway posts the result back to `/api/v1/payments/<provider>/callback`.
  4. The API checks the hash and marks the order paid. Handling the same callback twice is safe.
  5. A job checks back with the gateway on orders still pending.
- **Bank transfer:** the customer uploads a receipt to a private bucket. Admin verifies it and marks
  the order paid.
- **Admin (`/admin`):**
  - book CRUD, cover upload, CSV import
  - stock, orders and status changes, courier and tracking entry
  - payment verification, coupons, shipping rates

## 7. Environments

| Env | Branch | Where | Database |
|---|---|---|---|
| Local | any | `docker compose up` (Caddy, web, api, worker, Postgres) | local Postgres container |
| Staging | `develop` | second Compose stack on the VPS, `staging.<domain>` | separate Supabase project |
| Production | `prod` | main Compose stack on the VPS, `<domain>` | production Supabase project |

Secrets live in GitHub Actions environments (`staging`, `production`) and in each stack's `.env`
on the VPS. They are never committed.

## 8. Delivery phases

1. **Foundation:**
   - monorepo, Prisma schema + seed
   - API and web skeletons, health check
   - Compose + Caddy, CI, deploy pipeline
   - VPS hardening, Cloudflare DNS
2. **Catalog:** admin book CRUD, covers, CSV import; storefront home, category, book and search
   pages; SEO (metadata, sitemap, JSON-LD).
3. **Orders + COD:** cart, checkout, shipping rates, order creation, COD confirmation, admin order
   management, customer accounts, emails.
4. **Online payments:** bank transfer with receipt upload; JazzCash, then Easypaisa, both in
   sandbox first, then live.
5. **Launch hardening:** rate limits, backups, monitoring (uptime + Sentry), analytics, policy pages,
   load test.
6. **After launch:** courier API booking, WhatsApp notifications, reviews, wishlist, used books, Urdu UI.

## 9. Testing strategy

- **Unit (Vitest, written before the implementation):**
  - pricing and shipping calculations
  - order status transitions
  - payment hash signing and verification, checked against the gateways' documented examples
  - phone/ISBN validators, slug builder
- **Integration:**
  - Every API route is tested through `app.inject()` against a real Postgres container.
  - Each route is tested with no login, as a customer, and as an admin.
  - Order creation is tested for stock holds and for two orders racing for the last copy.
- **End-to-end (Playwright):**
  - browse → cart → COD checkout → admin confirms → order shows `CONFIRMED`
  - bank-transfer upload → admin verify
  - Gateways are stubbed only at the HTTP boundary.
- **Smoke:** after each deploy, `GET /api/health` responds and the home page renders through Cloudflare.

## 10. Open items

- [ ] Domain (.pk through PKNIC, or .com) on Cloudflare nameservers
- [ ] VPS in Mumbai or Singapore (2 vCPU / 4 GB) with SSH access
- [ ] JazzCash and Easypaisa merchant onboarding (start early; approval takes weeks)
- [ ] Shipping rates by city and the current courier
- [ ] Catalog source (spreadsheet, POS export, or entered by hand)
