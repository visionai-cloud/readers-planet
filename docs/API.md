# API reference

Base path `/api`. Errors always look like `{ "error": { "code", "message", "issues"? } }`; `issues` lists failing
fields on `400 VALIDATION_FAILED`. Prices are integer paisa. Request and response types: `packages/shared`.
A change the database itself refuses after the route's own checks passed (two saves racing for the same ISBN, say) is
`409 CONFLICT` for a duplicate value and `400 VALIDATION_FAILED` for a value too long, a missing reference or a broken
rule; a record removed in the meantime is `404`; any other database failure is `500` without the database's
message. A body over a route's size limit is `413 TOO_LARGE`.

## Health

`GET /api/health`: `200 { status: "ok", version, checks: { database: "ok" } }`, or `503` when the database is down.
Never cached.

## Staff sign-in (`/api/auth/*`, Better Auth)

Staff only: customers sign in under `/api/account/auth` (below), and each sign-in refuses the other's accounts with the
same answer as a wrong password. There is no public sign-up here: accounts are created with
`pnpm --filter @rp/api create-staff --email … --name "…"` (the password is asked for, never passed as a flag). On a
server, run it in the API container, so the production database URL never leaves it:
`docker compose exec -it api node dist/scripts/create-staff.mjs --email … --name "…"`.
These endpoints answer in Better Auth's own error shape (`{ code, message }`), which its client expects, and are
never cached.

- `POST /api/auth/sign-in/email` `{ email, password }`: sets the session cookie, or, once the authenticator app is set
  up, answers `{ twoFactorRedirect: true }` and waits for the code.
- `POST /api/auth/two-factor/verify-totp` `{ code }`: the app's 6-digit code; then the session cookie is set.
  `POST /api/auth/two-factor/verify-backup-code` `{ code }`: each backup code works once.
- `POST /api/auth/two-factor/enable` `{ password }`: first sign-in only. Returns `{ totpURI, backupCodes }`; the app is
  set up once a code from it is verified with `verify-totp`.
- `POST /api/auth/sign-out`; `GET /api/auth/get-session`.

Cookies are `rp.*`, httpOnly, `SameSite=Lax`, and Secure whenever `SITE_URL` is https. Sessions last 12 hours, renewed hourly while in
use. Sign-in and two-factor attempts are limited to 5 a minute per client address (Fastify's `request.ip`: set
`TRUST_PROXY` to the proxies in front of the API), counted in the database. Behind Cloudflare, Caddy must pass the
visitor's address (`CF-Connecting-IP`) on, or every visitor shares the edge's limit (see docs/ARCHITECTURE.md).

## Customer sign-in (`/api/account/auth/*`, Better Auth)

A second Better Auth instance (`apps/api/src/customer-auth.ts`): open sign-up with an email address and password, no
authenticator step, cookies `rp-account.*` (httpOnly, `SameSite=Lax`, Secure on https), sessions of 30 days renewed
daily. Staff accounts are refused at sign-in. Errors are Better Auth's `{ code, message }`; never cached.

- `POST /api/account/auth/sign-up/email` `{ name, email, password }`: creates a `CUSTOMER` and signs in. Passwords are
  8–128 characters. Sending `role` (or any field the API doesn't take) is refused (`FIELD_NOT_ALLOWED`).
- `POST /api/account/auth/sign-in/email` `{ email, password }`; `POST /api/account/auth/sign-out`.
- `POST /api/account/auth/request-password-reset` `{ email, redirectTo }`: emails a link valid for an hour (the same
  answer whether or not the address has an account; nothing is sent to staff). The link goes through
  `GET /api/account/auth/reset-password/:token`, which sends the browser to `redirectTo?token=…` (or `?error=INVALID_TOKEN`).
  Without email configured it answers `400 RESET_PASSWORD_DISABLED`, and the store offers WhatsApp instead.
- `POST /api/account/auth/reset-password` `{ token, newPassword }`: signs every browser out.
- `POST /api/account/auth/change-password` `{ currentPassword, newPassword, revokeOtherSessions }`.

Limits per client address, counted in the database: sign-in 5 a minute, sign-up 10 an hour, reset requests 5 an hour.

## Customer account (`/api/v1/account/*`, signed-in customers only, `cache-control: no-store`)

No customer session: `401 UNAUTHENTICATED` (a staff session doesn't count). Changes must come from the store itself
(`Origin` equal to `SITE_URL`), else `403 CROSS_SITE`.

- `GET /api/v1/session` (any visitor, always 200): `{ customer: AccountProfile | null, wishlist: string[] }`, for the
  header and the hearts on books.
- `GET /api/v1/account` → `{ name, email, phone, wishlistCount }`; `PATCH /api/v1/account` `{ name, phone }` (phone in
  any Pakistani mobile format or empty; `409 PHONE_TAKEN` if another account uses it).
- `GET /api/v1/account/orders` → `{ orders }`: orders placed while signed in, newest first (100 at most), each with its
  `token` for the order's own page (`/orders/:number?t=`), its delivery state and its books (`titleUr` and `coverPath` for their covers, `editionId` for Buy again,
  `workSlug` for Write a review).
- `GET /api/v1/account/print-jobs` → `{ jobs }`: print jobs sent while signed in, newest first (100 at most): `{ number,
  token, title, status, copies, pricePaisa, priceFinal, createdAt }`. `token` opens the job's own page
  (`/print/jobs/:number?t=`). `pricePaisa` is staff's price once the files are checked (`priceFinal`), the quote
  before.
- `POST /api/v1/account/orders/claim` `{ number, token, phone? }` → `{ number }`: a guest order taken into the account
  with its own link (the order page's "Save your details for next time?"). Links get passed on, so the link alone isn't
  enough: the account's email must be the one given at checkout, or `phone` the mobile number on the order (any
  format). Without either: `403 CONFIRM_PHONE`; a wrong number: `400` on `body.phone`; more than 5 numbers tried in an
  hour by one account (10 for one order): `429 TOO_MANY_ATTEMPTS`. Wrong number or secret in the link: `404`; already
  in another account: `409 ORDER_IN_ANOTHER_ACCOUNT`; again by the same customer: no change. The order's own page
  (`GET /api/v1/orders/:number`) says `inAccount`.
- `GET /api/v1/account/addresses` → `{ addresses }` (default first); `POST` (201), `PUT /:id`, `DELETE /:id` (204).
  The first address is the default; a new default replaces the old one; removing the default makes the newest left
  the default. At most 10 (`409 TOO_MANY_ADDRESSES`). Another customer's address is `404`.
- `GET /api/v1/account/wishlist` → `{ items: WorkCard[] }` (books still visible, newest first);
  `GET /api/v1/account/wishlist/slugs` → `{ slugs }`; `PUT` and `DELETE /api/v1/account/wishlist/:slug` (204, both
  idempotent). A book shoppers can't see is `404`; at most 200 (`409 WISHLIST_FULL`). Only books shoppers can see
  count toward the limit and `wishlistCount`.
- Reviews (`@rp/shared/reviews`): `GET /api/v1/account/reviews` → `{ reviews }` (theirs, newest first, any state);
  `GET /api/v1/account/reviews/:slug` → `{ work, problem, review }`: whether they can review the book (`problem`
  `NOT_BOUGHT`, or `NOT_DELIVERED` while their order is on its way; null when they can) and their review if they wrote
  one; `PUT /api/v1/account/reviews/:slug` (`reviewInputSchema`: `rating` 1–5, `title?` up to 100, `body?` up to 2,000)
  → their review. Only for a book a delivered order of theirs had in it (else `403 NOT_A_BUYER`); one per book, all
  editions: a second PUT replaces it. Every write waits for staff (`PENDING`), and a change takes away the shop's reply
  to what it said before. A book shoppers can't see is `404`.
- Alerts (`@rp/shared/alerts`): `GET /api/v1/account/alerts` → `{ alerts }` (newest first: `kind`, `channel`, the
  `book` and edition or the `author`, `belowPaisa`, `createdAt`, `notifiedAt`); `POST /api/v1/account/alerts`
  (`alertInputSchema`: `{ kind: 'BACK_IN_STOCK' | 'PRICE_DROP', editionId }` or `{ kind: 'NEW_BOOKS', authorSlug }`)
  → 201 with the alert; `DELETE /api/v1/account/alerts/:id` (204; another customer's is `404`). The channel is
  `WHATSAPP` when the account has a mobile number, else `EMAIL`. A price drop is told once the edition costs less than
  `belowPaisa` (its price, sale included, when asked). Back in stock for an edition in stock is `409 IN_STOCK`; a book
  or author shoppers can't see is `404`. Asking again changes nothing, or switches a sent one-off alert back on.
- `POST /api/v1/account/wishlist/merge` `{ slugs }` (at most 50) → `{ added }`: a guest's wishlist, kept in their
  browser (cookie `rp-wishlist`), taken in when they sign in. Books shoppers can't see, or already there, are skipped;
  it stops at the limit.

`POST /api/v1/orders` with a customer session records the order as theirs.

## Admin (`/api/v1/admin/*`, staff only, `cache-control: no-store`)

Every admin route needs, in this order:
- a session: otherwise `401 UNAUTHENTICATED`;
- a staff account: otherwise `403 FORBIDDEN`;
- the authenticator app set up: otherwise `403 TWO_FACTOR_REQUIRED` (the admin then shows the set-up step);
- a session made by entering an authenticator or backup code: otherwise `403 SIGN_IN_AGAIN`. A session opened with
  the password alone (before the app was set up, or on a "trusted device") never reaches the admin;
- for anything but GET and HEAD, an `Origin` of the site itself: otherwise `403 CROSS_SITE`.

A session renewed while in use (hourly) comes back as a new `Set-Cookie` on admin responses too.

### `GET /api/v1/admin/me`

The signed-in staff member: `{ id, email, name }`.

### Orders and delivery zones (`/api/v1/admin`)

Schemas and answers: `@rp/shared/admin-orders`. Every step answers with the order as it is now.

- `GET /orders?view=to-confirm|to-verify|awaiting-payment|to-ship|shipped|all&q=&page=`: the lists staff work from (50 a page; the working lists
  oldest first, `all` newest first; `sort=oldest|newest` to change it), with `counts` of each working list. Filters:
  `payment=COD|BANK_TRANSFER`, `city` (any case), `from` and `to` (`2026-12-01`, Pakistan's days placed). `q` is an order number (`RP-10532` or
  `10532`), a phone number in any form (or its last digits), or part of a name. Each order carries `queue`: its
  confirmation `calls`, the `lastCall` (`{ outcome, at }`) and the customer's other orders by the same number
  (`history: { orders, delivered, refused }`), for the COD queue.
- `GET /orders/counts`: `{ toConfirm, toVerify, awaitingPayment, toShip, shipped }` alone (the admin's home).
- `GET /orders/many?ids=a,b`: up to 100 orders in full, in the order asked (packing slips); unknown ones left out.
- `POST /orders/bulk-ship` (`{ ids, courier }`, 1–100 orders): confirmed orders handed to one courier at once, each its
  own step without a tracking number: `{ shipped, skipped }` (order numbers; skipped ones had moved on or weren't
  ready).
- `GET /orders/export?view=&q=` (and the filters above): the same list as CSV, every page of it (up to 20,000 orders), for Excel: a byte order
  mark, Pakistan times, totals in rupees, and text that would run as a formula kept as text. `text/csv`, downloaded
  as `orders-<view>-<date>.csv`.
- `GET /customers?q=&city=&refused=1&account=yes|no&sort=recent|orders|spent&page=` (`@rp/shared/admin-customers`):
  every phone number that has ordered, 50 a page: the name, city and email from its latest order, whether any order
  was placed signed in (`account`), `orders`, `delivered`, `refused` (returned to origin), `cancelled` (not counting
  returned parcels), `spentPaisa` (delivered orders), `firstOrderAt`, `lastOrderAt`, `note` (staff's notes on the
  number: `{ text, by, at }`, or null), and `prepay`: `{ on, staff }`,
  whether the number must pay first (`prepayRequired`: 2 or more refused parcels, or staff's choice) and staff's choice
  while it holds (`{ choice: on|lifted, by, at }`, or null when the 2-refusal rule decides). `q` finds orders as the
  orders list does and shows their customers whole. `summary` (`{ customers, withAccount, refused, prepayOnly }`) is
  over everyone, whatever the filters; `prepayOnly` counts the numbers that must pay first.
- `PUT /customers/prepay` (`{ phone, prepayOnly }`, any way the mobile is written): staff put a number on prepay, or
  lift it. A lift covers the refusals the number has now: another parcel coming back puts it on prepay again. A choice
  the 2-refusal rule would make anyway drops staff's. Answers `{ phone, prepay }`.
- `PUT /customers/note` (`{ phone, note }`, up to 1,000 characters, trimmed): staff's notes on a number, shown on the
  customer and on each of their orders (`staffNote` below). Blank clears them. The same text saved again changes
  nothing, so they still say who wrote them. Answers `{ phone, note }`.
- `GET /customers/export` (the same filters): the list as CSV, every page of it (up to 20,000), Pakistan's days, spend
  in rupees, and whether each must pay first; downloaded as `customers-<date>.csv`.
- `GET /orders/:id`: the order in full: customer, address, `staffNote` (staff's notes on the number, as on the
  customers list, or null), lines (with the copies each took from the shelf),
  shipments, the timeline (newest first, with who did what), `payBy` (bank transfer: the time to pay by), `actions`
  allowed now, and `history`: the customer's other orders by the same number (`{ orders, delivered, refused,
  cancelled, prepay }`; refused is returned to origin, and not counted as cancelled too; `prepay`: the number must pay
  first). The COD queue's `queue.history` carries `prepay` too.
- `POST /orders/:id/call` (`{ outcome: no-answer|call-back|wrong-number, note? }`): a confirmation call that didn't
  settle a COD order, on its timeline (`type: call`, with who called); confirmed and cancelled are the steps below.
  Only while the order waits to be confirmed (`409 ORDER_CHANGED` otherwise, and for orders paid ahead).
- `POST /orders/:id/confirm` (`{ note? }`), `/cancel` (`{ reason }`), `/ship` (`{ courier, trackingNo? }`),
  `/deliver`, `/return` (`{ reason }`), `/notes` (`{ message }`). Confirm a pending order; ship a confirmed one (one
  shipment carrying the cash to collect); deliver a shipped one (completed, and paid for cash on delivery), or mark it
  returned when the courier brings the parcel back (refused at the door, not home): the order is cancelled with
  fulfilment `RETURNED_TO_ORIGIN`, its shipment returned, every copy it carried back on the shelf (those ordered in
  too), its payment unchanged, and the number counts a refusal; cancel any order that hasn't shipped, which puts back
  the copies it took from the shelf. A bank-transfer order whose receipt waits to be checked can't be
  cancelled (`409 RECEIPT_WAITING`): staff mark the payment received or reject the receipt first, since the money may
  have arrived. Each step is one conditional update: an order that has moved
  since is `409 ORDER_CHANGED`, so two staff acting at once can't both move it, and stock goes back once.
- `POST /orders/:id/verify-payment` (`{ paymentId }`, the receipt staff opened): the payment is received and the order
  confirmed in one step; a newer receipt sent meanwhile makes it `409 ORDER_CHANGED`. `POST /orders/:id/reject-payment`
  (`{ paymentId, reason }`): the receipt doesn't match; the customer sees the reason on
  their order page and can send another within a fresh 48 hours. `GET /payments/:id/receipt`: `302` to a 5-minute link to the receipt in the
  private bucket. `POST /orders/:id/mark-refunded`: a paid order that was cancelled (its timeline notes the refund
  owed) had its money sent back.
- `GET /bank-accounts`, `POST /bank-accounts` (201), `PATCH /bank-accounts/:id`, `DELETE /bank-accounts/:id`: the
  shop's accounts for bank transfer (`bankAccountInputSchema`: title, bank, account number, optional Pakistani IBAN
  stored without spaces, shown or hidden).
- `GET /shipping-zones`, `POST /shipping-zones` (201), `PATCH /shipping-zones/:id`, `DELETE /shipping-zones/:id`:
  delivery fees by city. A zone with no cities covers every other city; there is at most one, each city is in one
  zone, and names are unique (`409 CONFLICT` naming the field). Checkout charges the zones as they are at once.

- `GET /dashboard`: the admin's home: `today` (`{ orders, salesPaisa }`, Pakistan's day), `averageOrderPaisa` and
  `returnedPercent` over 30 days, `daily` (14 days of `{ date, cod, online }`), `lowStock` (stocked editions with 3
  copies or fewer, best sellers first) and `latest` (the 6 newest orders). Cancelled orders never count. Also
  `codConfirmedPercent` (of the COD orders of 30 days staff have decided, the share confirmed), `printing` (print jobs
  being printed), `awaitingStock` (orders not yet sent with a book to order in) and `newCustomers` (accounts opened
  today).
- `GET /reports?period=30d|month|90d` (`reportQuerySchema`; default `30d`): Reports (`AdminReport`).
  - **Periods:** the last 30 or 90 days to today against as many days just before, or this month against the same
    days of last month (`current`, `previous`: Pakistan days, both ends included). Orders count by the day they were
    placed.
  - **Figures, each `{ now, before }`:**
    - `sales` and `orders`: orders not cancelled, as the dashboard counts them. A refused parcel's order is
      cancelled too.
    - `printSales`: print jobs paid in the days, at staff's price, or the quote if no price was set.
    - `returned` (`{ now, before }`, percent with one decimal, or null with nothing sent): of the orders sent, the
      share the courier brought back.
  - **Breakdowns, for the current period:**
    - `codFunnel` (`{ placed, confirmed, shipped, delivered, returned }`): COD orders placed.
    - `payments` (`{ method, orders }[]`): orders not cancelled, by how they pay.
    - `returnsByCity` (`{ city, sent, returned }[]`): COD parcels sent, for cities with at least 10
      (`MIN_CITY_SENT`), the highest share first.
    - `topBooks`: the ten books with the most copies in orders not cancelled (`{ slug, title, coverPath, copies,
      salesPaisa }`; sales are line totals, before order discounts).
  - `400` for an unknown period.

### Discount codes (`/api/v1/admin`)

`@rp/shared/coupons`. A code's uses are the orders placed with it that weren't cancelled (a cancelled or returned order
gives its use back); a customer is a phone number. One code per order.

- `GET /coupons`: `{ items }`, newest first: each code with what it gives (`offer`), its value, minimum order,
  category (or the whole store), `startsOn` and `endsOn` (Pakistan's days: from the start of the first to the end of
  the last), limits, `used`, and `status` (`active`, `scheduled`, `ended`, `used-up`, `disabled`).
- `POST /coupons` (201) and `PATCH /coupons/:id` (`couponInputSchema`: code, kind `PERCENT` | `FIXED` |
  `FREE_DELIVERY` with the value it needs, minimum order, category, days, limits, on or off). `409` with the field for
  a code another has; `400` for a category that doesn't exist.
- `DELETE /coupons/:id` (204): only a code no order has used (`409 COUPON_USED` otherwise: switch it off instead).

### Reviews (`/api/v1/admin`)

Schemas: `@rp/shared/reviews`. Customers write reviews in their account (above); nothing shows on the store until staff
publish it.

- `GET /reviews?view=pending|low|published|rejected&page=`: one list, 20 a page, with `counts` of each. `pending`: to
  check, the longest waiting first; `low`: published, 2 stars or fewer, no reply yet; `published` newest first;
  `rejected` most recently decided first. Each review: `{ id, rating, title, body, status, reply, date, work, edition,
  customer: { name, city }, order: { id, number } }` (the name and city on the order).
- `POST /reviews/:id/publish` and `POST /reviews/:id/reject`: shows it on the store, or keeps (or takes) it off.
- `PUT /reviews/:id/reply` (`reviewReplySchema`: `{ reply }`, up to 1,000 characters; blank removes it): the shop's
  reply, shown under the review.
- `GET /counts`: what waits for staff, for the sidebar: the order queues, `newRequests`, `printToCheck` and
  `reviewsToCheck`.
### Alerts (`/api/v1/admin`)

Customers' alerts are sent by hand for now (no message provider yet).

- `GET /alerts`: what to send now, `{ groups, due, waiting }`. A group is something that happened (`kind`, the `book`
  with its edition and current price, or the `author`) with its `recipients`: `{ alertId, name, phone, email, channel,
  since, newBooks }`, the ones waiting longest first. Due: an edition the store shows with copies again (back in
  stock); costing less than when they asked (price drop); visible books by the author added since they asked or were
  last told (`newBooks`). `waiting`: the open alerts not due yet.
- `POST /alerts/notified` (`alertsNotifiedSchema`: 1–200 `ids`) → `{ notified }`: they were told, now. Back in stock
  and price drop are then done; following an author carries on, for the books after that.
- `GET /counts` also gives `alertsDue`, for the sidebar.

### Store content (`/api/v1/admin`)

Schemas: `@rp/shared/content`. Nothing here shows in the store until it is set or published.

- `GET /settings`, `PUT /settings`: the store's details (registered name, NTN, support email, address, hours,
  return days, gift wrap's fee in paisa (`giftWrapPaisa`: null not offered, 0 free, up to Rs 10,000), social links).
  Blank is null; links must be `https://`.
- `GET /pages`: every help page the store has a place for (`HELP_PAGES`), written or not. `PUT /pages/:slug`
  (`{ title, body, isPublished }`): a page's text (the Markdown subset in `apps/web/lib/markdown.ts`); publishing
  needs a body. An unknown slug is `404`.
- `GET /book-requests?status=NEW|FOUND|UNAVAILABLE`: the 100 newest requests and `counts` by status.
  `PATCH /book-requests/:id` (`{ status, staffNote }`).
- Social posts, the home page's "From our shelves to your feed" (`@rp/shared/social`), each answering every post as
  it now is, in order: `{ posts: [{ id, imagePath, url, label }] }`:
  - `GET /social`.
  - `POST /social/images`: a post's picture, the image itself as for covers (JPEG, PNG or WebP, 5 MB, `400
    NOT_AN_IMAGE`, `503 COVERS_UNAVAILABLE`), kept at `social/<content hash>.<ext>` in the `covers` bucket: `201 {
    imagePath }`.
  - `POST /social` (`socialPostInputSchema`: `imagePath`, `url`, `label`): `201`, added at the end. The link must be
    an `https://` post on Instagram, TikTok, YouTube or Facebook; the label up to 80 characters. Up to 24 posts (`409
    TOO_MANY_POSTS`).
  - `PATCH /social/:id` (`url` and/or `label`), `PUT /social/order` (`{ ids }`, every post once; `409 POSTS_CHANGED`
    otherwise), `DELETE /social/:id` (its picture leaves the bucket unless another post shows it).

### Print on demand (`/api/v1/admin/print`)

Schemas: `@rp/shared/print`.

- `GET /print/settings`, `PUT /print/settings` (`{ isOpen, rates }`): the rates (`printRatesSchema`: paisa per page by
  inside and paper, size multipliers in thousandths, binding and finish prices, page limits, discounts) and whether
  the store shows print on demand. Opening needs rates (`400 RATES_REQUIRED`).
- `GET /print/board`: the jobs still being worked (`RECEIVED`, `NEEDS_FIX`, `AWAITING_PAYMENT`, `PRINTING`, `SHIPPED`),
  `columns` by stage, oldest first, up to 50 each, with `paidAt` and `updatedAt`; and `counts` of every stage.
- `GET /print/jobs?status=`: the 100 newest jobs and `counts` by stage. `GET /print/jobs/:id`: a job in full, with
  15-minute links to its files. `PATCH /print/jobs/:id` (`{ status, finalPaisa?, message?, staffNote? }`): move it on
  (`PRINT_MOVES`; others are `409 PRINT_JOB_CHANGED`) or, with the same status, change its notes. Asking for payment
  needs a final price; asking for a fix needs a message; moving to printing records the payment.

### Catalog editing (`/api/v1/admin/catalog`)

Request schemas: `@rp/shared/catalog-admin`. Money is integer paisa. Nothing is deleted: books and editions are hidden
(`isActive: false`); orders keep pointing at editions. Every change clears the category cache, so the store's category
counts follow at once; other storefront pages follow within a minute (their own cache).

- `GET /works?q=&status=all|active|hidden&stock=any|low|out&supplier=<id>|none&page=&pageSize=`: every book, hidden ones included, newest
  first: `{ items, total, page, pageSize, pageCount }`. `q` matches the title or an edition's printed title (English, or
  Urdu folded as the store's search folds it), an author's name or other spelling, or an ISBN in any form, hidden
  editions included. `%` and `_` are matched literally. `stock=low` is an active stocked edition with 1–5 copies, `out` one with none.
  `supplier` is a book with an edition from that supplier, or (`none`) with an edition that has no supplier yet; with a
  stock filter, both must hold. Each book carries `coverPath` (the default edition's cover, or else the first edition's
  that has one) and `category` (the primary category's names from the top, `["Fiction", "Classics"]`, or `null`); each
  edition its `publisher` and `supplier`.
- `GET /works/:id`: one book for the editor: fields, `contributors` (in order, with roles), `categories`
  (`{ primary, others }`) and every edition, hidden ones included.
- `POST /works` (201) and `PATCH /works/:id`: the book's fields. `contributors` and `categories` replace the whole list
  when sent. A web address (`slug`) is made from the title when not given (`atomic-habits`, or one past the highest
  number in use: `atomic-habits-2`…). One that another book has, or had, is `409 CONFLICT`. Changing a book's address
  keeps the old one as a permanent redirect (below); going back to one of its own old addresses is allowed. A book with
  no category stays out of the store.
- `POST /works/bulk` (`bulkWorksSchema`: 1–100 book `ids`, `action` `hide` | `show` | `move` | `add` | `sale` |
  `end-sale` | `stock`, `categoryId` for `move` and `add`, `percent` (1–90) for `sale`, `stockQty` (0 or more) for
  `stock`): books ticked in the list, changed in one transaction. `sale`, `end-sale` and `stock` lock the books' editions
  first, in id order, as checkout does, so they wait behind an order holding one rather than deadlocking with it. `move` makes the category their main one (the old main goes, extra categories stay); `add` adds it as an
  extra (the main one for a book with none), leaving a book that already has 20 extras, the most the book editor
  saves. `sale` sets every edition's sale price to its price less `percent`, rounded down to the rupee
  (`salePriceFor`), replacing any it has; `end-sale` clears them. `stock` sets every edition's stock to `stockQty`, as
  a stock count: set outright, unlike `PUT /editions/:id/stock`, which checks the count staff saw. Answers `{ changed, unchanged, missing, offStore,
  full }`: books changed, already as asked, deleted meanwhile; books shown on the store that can't appear on it after the
  change (no category it shows, counting one under a hidden category, or no edition on sale; never counted for `hide`,
  `sale`, `end-sale` or `stock`);
  for `add`, books left because they have the most extras; and `noEditions`, for `sale`, `end-sale` and `stock`, books
  with no editions yet (nothing to set, so not counted as already as asked). `400` on the field for a category that doesn't exist.
- `POST /works/:id/editions` (201) and `PATCH /editions/:id`: an edition. ISBN-10 or -13, hyphens allowed, stored as
  ISBN-13; one another edition has is `409 CONFLICT`. A sale price must be below the price after the change. A book's
  first edition is its default; making another the default unsets the old one. A book always has a default: unticking
  it on the default edition is `400` (make another edition the default instead). A new edition names its `supplierId`
  (`400` "Choose a supplier" without one; `400` on the field for one that doesn't exist); a change can set, change or
  clear it (editions added before suppliers were kept have none). Answers carry `supplier: { id, name } | null`.
- `PUT /editions/:id/stock` (`editionStockSchema`: `{ stockQty, was }`), from the books list: sets the count only while
  it is still `was`, the count staff saw. If an order took a copy meanwhile it is `409 STOCK_CHANGED`, with the count as
  it is now in `error.stockQty`, and nothing changes.
- `GET /contributors?q=`, `POST /contributors` (201); `GET /publishers?q=`, `POST /publishers` (201): finding and adding
  people (by name, Urdu name or other spelling, matched as the store's search matches them, closest first) and
  publishers (by name or Urdu name) for the editor. Up to 20 each.
- `GET /categories`: every category, hidden ones included, as a tree (depth first; siblings by sort order, then name),
  each with its `slug`, `sortOrder`, `workCount` (books listed in it, not below it) and `totalCount` (books in it or
  below it, each once).
- `POST /categories` (201, `categoryInputSchema`) and `PATCH /categories/:id` (`categoryPatchSchema`: the whole category,
  so a field left out is `400`, never reset): `name`, `nameUr?`, `slug?`, `parentId`,
  `sortOrder`, `isActive`): without a slug, one is made from the name, numbered if its parent already has it (`classics-2`; `category` for an
  Urdu-only name), or kept on an edit. A new parent
  or slug moves the category and everything inside it; their old paths are kept (`CategoryPath`) and redirect. A
  category can't go under itself or anything inside it (`400`), nor deeper than 6 levels (`MAX_CATEGORY_LEVELS`,
  `400`), nor onto a path another category has (`409`); it can take over a path a moved category left behind.
  `DELETE /categories/:id`: only when nothing is under it and no book is listed in it (`409 IN_USE` otherwise, also when
  a colleague's save adds one while it is being deleted).
- `GET /contributors/list?q=&missing=photo|bio&page=` and `GET /publishers/list?q=&page=`: everyone, alphabetically
  (or matching `q`, people closest first; `missing`: only people without a photo, or a bio), 50 a page: `{ items,
  total, page, pageCount }`. People carry `bio`, `tagline`, `photoPath`, `aliases` and `workCount` (books crediting
  them, on the book or an edition, any role); publishers carry `editionCount`.
- `GET` (with `hasStorePage`: a visible book as author), `PATCH` and `DELETE /contributors/:id` (`contributorPatchSchema`: `name`, `nameUr`, `slug?`, `bio`,
  `tagline` (up to 120 characters, the line under their name), `aliases`) and `/publishers/:id` (`publisherPatchSchema`:
  `name`, `nameUr`, `slug?`). Edits send the whole record: `nameUr`, `bio` and `tagline` may be blank (none) but not
  left out (`400`). A person's new slug keeps the
  old one (`ContributorSlug`; renames go one at a time): their old page redirects, and no new person is given it. Publishers keep no old slugs
  (they have no page; a changed slug changes the store's `?publisher=` filter). A slug another has is `409`. Delete only
  what nothing uses: a person no book or edition credits, a publisher no edition names (`409 IN_USE` otherwise).
- Suppliers (staff only: where the shop buys each edition; no public route returns one): `GET /suppliers?q=` (up to 20
  by name, for the edition editor: `{ items: [{ id, name }] }`), `GET /suppliers/options` (every name, for the books
  list's filter), `GET /suppliers/list?q=&page=` (alphabetical, or `q` in the name, contact person or city; 50 a page:
  `{ id, name, contactName, phone, email, city, address, notes, publisher, editionCount }`), `POST /suppliers` (201,
  `supplierInputSchema`: `name` and optional details; from the edition editor, a name alone), `GET`, `PATCH`
  (`supplierPatchSchema`: the whole supplier; a blank detail is none, one left out `400`) and `DELETE /suppliers/:id`
  (only when no edition names them, else `409 IN_USE`). Names are unique whatever their case (`409` on `name`). A phone
  takes digits, spaces, `+`, `-`, dots and brackets, 7 digits or more. `POST /suppliers/from-publisher` (`{ publisherId
  }`): the supplier that is that publisher (`publisher` on the supplier), made by the publisher's name when there is none
  (a supplier of that name not yet tied to a publisher is tied to this one; one tied to another publisher is `409`).
- `PUT /contributors/:id/photo` and `DELETE /contributors/:id/photo`: a person's photo for their page, by the same rules
  and in the same bucket as covers (below), at `authors/<id>/<content hash>.<ext>`: `{ photoPath }`.
- Possible duplicate people (`@rp/shared/duplicates`):
  - `GET /contributors/duplicates`: `{ pairs: [{ keep, other, why }] }`, up to 20. Each person is
    `{ id, slug, name, nameUr, workCount }`; the one with more books is `keep` (on a tie, the one added first).
    `why` is `spacing` (the same name without spaces and punctuation), `urdu` (the same Urdu name), `sound` (the same
    consonants, so other vowels or doubled letters: Hamid, Hameed) or `spelling` (pg_trgm similarity 0.6 or more).
    Pairs staff said are different are left out.
  - `POST /contributors/:id/merge` (`{ into }`): in one transaction, the person's book and edition credits move to
    `into` (once, where both were credited the same way); their page address and old addresses lead to `into`'s
    page (`301 MOVED` on the store's API); their name and other spellings join `into`'s other spellings; `into`'s
    blank Urdu name, biography or photo are filled from theirs. Then they are deleted. Answers `{ kept: { id, slug,
    name } }`. Merging someone into themselves is `400 SAME_PERSON`.
  - `POST /contributors/distinct` (`{ a, b }`): the two are different people, not suggested again (`204`; again: no
    change).
- `PUT /editions/:id/cover`: the edition's front cover. The body is the image itself, sent as `image/jpeg`,
  `image/png`, `image/webp` or `application/octet-stream` (other types `415`). Its real type is read from its bytes,
  whatever the browser called it: JPEG, PNG or WebP, else `400 NOT_AN_IMAGE`. Up to 5 MB (`413 TOO_LARGE`). Stored in the public `covers` bucket at `editions/<id>/<content hash>.<ext>`,
  so a new image gets a new address. Answers `{ coverPath }`. `503 COVERS_UNAVAILABLE` when the API has no
  `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
- `POST /import`: `{ csv, apply }`. A CSV file of editions (template and columns: `IMPORT_TEMPLATE` in
  `@rp/shared/catalog-import`; up to 2,000 rows and 2 MB), checked (`apply: false`, nothing saved) or saved (`apply:
  true`, all in one transaction, only when no row has an error). A known ISBN updates that edition's price, sale price,
  stock and supplier (blank cells are left alone; a sale price of 0 ends the sale). Otherwise a row is an edition of the
  book with the same title and author (in the catalog or earlier in the file; without an ISBN, matched by format,
  language and publisher), or a new book; a new edition needs its Supplier. New people, publishers and suppliers are
  created by name (suppliers matched whatever their case; a new supplier named as a publisher is tied to it). Answers `{ applied, problems, counts:
  { book, edition, update, unchanged, error }, rows: [{ line, action, title, isbn, messages }] }`.
- `DELETE /editions/:id/cover`: back to the drawn cover: `{ coverPath: null }`. A replaced or removed image is
  deleted from the bucket, so it stops being served (stored covers are cached for a day); if that fails, the change
  still stands and the API logs it.
- Look inside (`@rp/shared/look-inside`), each answering the edition's pages as they now are, `{ pages: [{ id, path,
  caption }] }`, in order:
  - `POST /editions/:id/pages`: adds a sample page at the end (`201`). The body is the image, as for covers (same types,
    5 MB, `400 NOT_AN_IMAGE`, `503 COVERS_UNAVAILABLE`), stored at `editions/<id>/pages/<content hash>.<ext>` in the
    `covers` bucket. Up to 20 pages (`409 TOO_MANY_PAGES`); the same image twice is `409 SAME_PAGE`.
  - `PATCH /editions/:id/pages/:pageId`: `{ caption }` (`samplePagePatchSchema`: up to 60 characters; blank or null
    for none).
  - `PUT /editions/:id/pages/order`: `{ ids }`, every one of the edition's pages once, in the new order
    (`409 PAGES_CHANGED` when they aren't the edition's pages as they are now).
  - `DELETE /editions/:id/pages/:pageId`: takes the page off and its image out of the bucket (if that fails, the page is
    still gone and the API logs it).
  - `PUT /editions/:id/video`: `{ videoUrl }` (`editionVideoSchema`): a YouTube link (watch, youtu.be, Shorts, embed or
    live), kept as `https://www.youtube.com/watch?v=<id>` or `/shorts/<id>`; null or blank takes it off. Anything else
    is `400` with the message on `body.videoUrl`. Answers `{ videoUrl }`.
  - A page or edition that doesn't exist, or a page of another edition, is `404`.

Unknown ids are `404 NOT_FOUND`; a referenced person, category or publisher that doesn't exist is `400` naming the field.

## Catalog (public, `cache-control: public, max-age=60`)

### Store content and print on demand (public)

- `GET /api/v1/store` (60 s): `{ settings, pages }`: the store's details and the published help pages' titles.
- `GET /api/v1/pages/:slug` (60 s): a published help page, else `404`.
- `GET /api/v1/social` (60 s): `{ posts }`, the first six social posts in staff's order, for the home page.
- `POST /api/v1/book-requests` (`bookRequestSchema`; no-store): `201 { ok: true }`. 5 an hour per phone and 20 per
  address, then `429 TOO_MANY_REQUESTS`.
- `GET /api/v1/print` (60 s): `{ open, rates }`; rates only while open.
- `POST /api/v1/print/jobs` (`printJobSchema`; no-store): priced on the server; `201 { number, token }`. The same
  `requestId` again gives the same job. `409 PRINT_CLOSED` while closed; 5 an hour per phone, 20 per address. Sent
  by a signed-in customer, the job also shows in their account (`GET /api/v1/account/print-jobs`).
- `GET /api/v1/print/jobs/:number?token=`: the job as its customer sees it; `404` for a wrong number or secret.
- `POST /api/v1/print/jobs/:number/files/interior|cover?token=`: the file's own bytes (inside pages: a PDF up to 50
  MB; cover: PDF, JPEG or PNG up to 20 MB), into the private `print-files` bucket. Taken while the job's files can
  change (`409 PRINT_JOB_CHANGED` after); a file sent to fix something sends the job back to be checked.

### Cart and checkout (`cache-control: no-store`, no sign-in)

Request schemas and answers: `@rp/shared/checkout`. The cart lives in the browser; the API prices it again each time.

- `POST /api/v1/checkout/quote`: `{ items: [{ editionId, quantity }], city?, code?, giftWrap? }` (1–30 editions, 1–10
  of each) → `{ lines, removed, subtotalPaisa, delivery, code, giftWrap, totalPaisa, problems, cities, freeOverPaisa }`.
  `giftWrap` is `{ feePaisa, chosen }` while staff offer gift wrap (Store details), else null; its fee is in the total
  when asked for (`giftWrap: true`), and no discount code takes anything off it. A discount `code`
  (any case and spacing) comes back as `{ code, kind, offer, discountPaisa, problem }`: what it takes off, or why it
  doesn't apply (`problem`, nothing taken off; a code the shop doesn't have, or has switched off, reads the same, with
  `kind` null and `offer` empty); `totalPaisa` is the subtotal and delivery less it. After 30 codes the shop doesn't
  have from one client address in an hour, codes aren't checked from it until the hour is up. Editions the shop
  doesn't sell (removed or hidden) are listed in `removed` by id only, for the cart to drop. Each line carries today's
  price, availability, the most that can be ordered (`maxQuantity`, for books kept in stock) and its `problem`
  (`Out of stock`, `Only N left`, with a `problemCode`); lines with a problem are left out of the totals. Delivery is
  priced once `city` is given: by the city's zone (or the catch-all zone), first kilo plus each started kilo after it
  (500 g for an edition with no weight), free from the zone's threshold (on the books' prices, before any discount).
  `problems` lists why the order can't be placed as it is (lines; no delivery to the city; no cash on delivery there);
  a code that doesn't apply isn't one of them.
- `POST /api/v1/orders`: the checkout (`orderRequestSchema`: contact, address, `giftWrap` (saved with the order as
  `giftWrap` and `giftWrapPaisa`, the fee then; refused with `409 CART_CHANGED` if the shop doesn't offer it now; a
  changed fee shows as a changed total), an optional discount `code` (saved with
  the order: `couponId`, `discountPaisa`; refused with `409 CART_CHANGED` and the reason if it doesn't apply now, for
  example used up, or already used by this phone number; its last use goes to one of two orders racing for it; counted
  towards the same per-address limit on codes as the quote), `paymentMethod` (`COD`, or `BANK_TRANSFER` while the shop
  has an active bank account; cash on delivery is refused where the city's zone doesn't allow it, which the quote shows
  as `delivery.codAllowed`, and for a phone number that must pay first (2 or more parcels returned, or staff's
  choice), `409 PREPAY_REQUIRED`, which suggests bank transfer while the shop takes it, and speaks of the parcels only
  when they are why; the number is checked as sent and only once nothing else stops the
  order, so neither the quote nor a request made to fail can be asked whose parcels came back), and a
  `checkoutId` made once per checkout page). Priced and checked again in one transaction; stock is held at once (all
  copies of a book kept in stock, or what there is of one ordered in). `201 { number, token }`; the same `checkoutId`
  again is `200` with the same number and the same link (the token is derived from the checkout id with the server's
  secret); with a different cart or number it is `409 CHECKOUT_USED`. Each line records the copies it took from the
  shelf (`stockTaken`), for a cancellation to put back. `409 CART_CHANGED` when the cart can't be ordered as it is (or
  another order took the last copies), `429 TOO_MANY_ORDERS` after 5 orders from one phone number, or 30 from one client address, in an hour, `400`
  naming the fields.
- `GET /api/v1/payment-methods`: `{ bankAccounts }`, the shop's active accounts (`PublicBankAccount`). Checkout
  offers bank transfer while there is one.
- `POST /api/v1/orders/:number/receipt?token=`: a bank-transfer receipt for the order behind the link: the file itself
  as `image/jpeg`, `image/png`, `image/webp`, `application/pdf` or `application/octet-stream`, its type read from its
  bytes (`400 NOT_A_RECEIPT` otherwise), up to 5 MB (`413`). Stored in the private `receipts` bucket at
  `orders/<number>/<content hash>.<ext>`; the order waits for staff (`paymentStatus: AWAITING_VERIFICATION`). A receipt
  sent while the last one waits takes its place (the older stays on record). Up to 10 receipts an hour per order
  (`429 TOO_MANY_ATTEMPTS`). `409` for a cash-on-delivery order, or one already paid or closed; `503
  RECEIPTS_UNAVAILABLE` without storage. Answers the order as `GET /orders/:number` does.
- `POST /api/v1/orders/track`: `{ number, phone }` (`RP-10532` or `10532`; the phone in any form) → the order's
  progress (`TrackedOrder`): first name, city and area, the books (with what their covers are drawn from), the total, and `progress` (placed, confirmed,
  shipped with courier and tracking number, delivered, cancelled). Less than the order page shows, since a number and
  phone could be guessed. A wrong number or phone is the same `404`. Misses are limited to 30 per client address
  (an IPv6 /64 counts as one) and 10 per phone number in 15 minutes, then `429 TOO_MANY_ATTEMPTS`: never per order
  number, which would let anyone lock an order's owner out. Counts are kept in the database (`RateLimit`, keys
  `track:…`), so restarts don't reset them; each lookup is counted before it runs, and a correct one is given back.
- `GET /api/v1/orders/:number?token=`: the order as its customer sees it (phone masked, with its `progress`, and what each book's cover is drawn from), only with the secret from
  their link (stored as a SHA-256 hash); `404` otherwise.
- `progress` (on both) also has `payBy`: for a bank-transfer order not paid yet and not sent a receipt, the time to
  pay by (48 hours from the order, or from a rejected receipt), else `null`; and `notPaidInTime`: the order was
  cancelled because the transfer didn't arrive by then. The worker cancels such orders every 5 minutes (event type
  `expired`, no staff member) and puts their stock back.

### `GET /api/v1/sitemap` and `GET /api/v1/sitemap/works?page=`

For the store's sitemap files (`/sitemap.xml`, an index of `/sitemaps/pages.xml` and `/sitemaps/books-N.xml`).
`/sitemap`: `{ categories: [{ path }], authors: [{ slug }], workPages }`. `/sitemap/works?page=N`: `{ items: [{ slug,
updatedAt }] }`, 10,000 books a page (`SITEMAP_PAGE_SIZE`) by slug; `updatedAt` is the latest of the book's and its
active editions' changes. Same visibility rule as the pages: visible books, visible categories with at least one
visible book, and authors (AUTHOR role) of a visible book. `cache-control: public, max-age=3600`.

### `GET /api/v1/delivery-zones`

The delivery rates staff set (admin: Delivery zones), for the delivery page: `{ zones: [{ name, cities, firstKgPaisa,
extraKgPaisa, freeOverPaisa, codAllowed, etaMinDays, etaMaxDays }] }` in their order. A zone with no cities covers
every city no other zone lists. Checkout prices a parcel the same way. `cache-control: public, max-age=60`.

### `GET /api/v1/categories`

The active category tree. Each node: `{ path, name, nameUr, workCount, children }`. `workCount` counts visible books
in the category or anything under it, each book once. Categories and counts are cached in-process for 60 s, so a count
can trail a listing's live `total` by up to a minute after a catalog edit.

### `GET /api/v1/works`

Books, one card per book. Query (all optional; schema `listQuerySchema` in `@rp/shared/catalog-query`). Lists accept
comma-separated values, repeated keys, or both; blank values (`?priceMax=`) count as not set:

| Param | Example | Meaning |
|---|---|---|
| `q` | `atomic habits` | Search (2–100 characters): English or Urdu title, author name or spelling, publisher, ISBN (with or without hyphens). Tolerates typos |
| `category` | `fiction/classics` | Category path; includes everything under it. Unknown or hidden → `404`; a path staff moved → `301 MOVED` with the new path in `slug`, the other parameters kept (the store redirects) |
| `author` | `james-clear` | Author slug (AUTHOR role only; translators, editors and foreword writers don't count) |
| `language` | `en,ur,pa-Arab` | Edition language codes (BCP 47) |
| `format` | `PAPERBACK,HARDCOVER` | Edition formats |
| `availability` | `in_stock,on_order` | `in_stock`, `on_order`, `preorder`, `out_of_stock` |
| `publisher` | `sample-publisher-a` | Publisher slugs |
| `authors` | `james-clear,umera-ahmed` | Books by any of these authors (AUTHOR role): the Author filter. `author` (one) scopes an author's page |
| `sale` | `true` | Only books on sale (a sale price below the normal one) |
| `rating` | `4` | Books rated this many stars and up on Goodreads (1–4): the average staff typed, with its count. Cards fill their stars to the whole star below the average, so a card showing four stars is always in `rating=4`. The store offers 4 and 3, as one choice |
| `priceMin`, `priceMax` | `50000` | Paisa, compared with the price the shopper pays (sale price if any) |
| `sort` | `newest` | `relevance` (default when searching; needs `q`), `newest` (default otherwise), `bestselling` (copies in confirmed or completed orders in 90 days, excluding refused and refunded), `price_asc`, `price_desc`, `title` |
| `page`, `pageSize` | `2`, `24` | Page 1–500; 1–48 per page (default 24). Past the last page → `404` |
| `facets` | `false` | Skip the filter counts (`facets: null`), for shelves that only need a few books |

Response: `{ items, total, page, pageSize, pageCount, facets, category? }`.
- Each item: `{ slug, title, titleUr, authors, editionCount, edition }`. `edition` is the best edition matching the
  filters: one that can be bought first, then the default, then the cheapest. It has `price` (`pricePaisa`, and
  `wasPaisa` / `percentOff` when on sale; the percentage is rounded down) and `availability` (`state`, `canBuy`,
  `etaDays` or `releaseDate`).
- `facets.language|format|availability|publisher|author`: `[{ value, count, label? }]` (`label`: a publisher's or an
  author's name). Each facet counts as if its own filter were not applied, so other values stay visible after one is
  picked. `facets.onSale`: how many of the books on the list are on sale. `facets.rating`: `[{ value: '4' | '3',
  count }]`, how many are rated at least 4 and at least 3 stars on Goodreads, in that order (steps no book reaches are
  left out), counted as if the rating filter were not applied.
- `category` (when filtering by one): `{ path, name, nameUr, breadcrumb, children[{ path, name, nameUr, workCount }] }`.

Page numbers rather than cursors: category pages need stable `?page=N` URLs for shoppers and search engines, and
categories hold at most a few thousand books, so the skipped rows stay cheap.

Searching for an ISBN shows that exact edition on the card. How matching works:
- Urdu is folded on both sides (`foldUrdu()` in `@rp/shared`, `app.urdu_fold()` in the database): vowel marks removed,
  Arabic-keyboard letters mapped to Urdu, so پیر کامل, پیرِ کامل and پير كامل all match.
- Substring matches and typos use trigram indexes (`pg_trgm`, in the `extensions` schema). Typos match at pg_trgm's
  default word similarity of 0.6: about one typo per word ("atomc habits" matches, "atomc habbits" doesn't).
- Each table is searched through its own index (titles, editions and ISBN, people and their other spellings,
  publishers), then results are combined. Only active editions count, and searches with fewer than 2 letters left
  after folding are rejected.
- The card shows the edition that itself matched (ISBN, printed title, publisher) when there is one.
- Ranking: exact ISBN, then exact or starts-with title (English or Urdu), then the closest title or name (any spelling);
  ties go to the title closest as a whole.

### `GET /api/v1/search/suggest?q=`

Suggestions while typing (`q`: 2–100 characters): `{ works, authors }`. `works`: up to 6 books, ranked like the full
search, each `{ slug, title, titleUr, authors, edition }`. `authors`: up to 3 matching authors (AUTHOR role) with visible books,
each `{ slug, name, nameUr, workCount }`, ranked by their closest name or spelling. Skips the count query, so it
stays cheap per keystroke.

### `GET /api/v1/contributors`

Authors A–Z: `{ authors: [{ slug, name, nameUr, photoPath, workCount }] }`, every person with a visible book as author,
by name (up to 5,000). `photoPath`: in the covers bucket, or `null` (the store shows initials).

### `GET /api/v1/contributors/:slug`

An author's page: `{ slug, name, nameUr, bio, tagline, photoPath, workCount, languages, editionCount, series }`.
`tagline`: the line under their name; `photoPath`: in the covers bucket, or `null` (the store shows initials);
`languages`: the languages their visible books' active editions are in, the one most of their books are in first.
`editionCount`: the active editions of their visible books. `series` lists every series their books belong to, each
with all its visible books in reading order (`{ position, slug, title, titleUr, languageCode, price, languages, edition
}`: the language and price of the edition a card shows, every language the book's active editions are in, that one
first, and that edition's `{ id, format, coverPath, availability }` for its cover and Buy the set). Their books:
`GET /api/v1/works?author=<slug>`. Only the AUTHOR role counts: `404` when unknown, or when they have no visible book
as author (translators, editors and foreword writers don't have author pages). An old slug (staff changed it) is
`301` with `{ error: { code: 'MOVED', message, slug } }` when the new one has a page (else `404`); the store's author
page redirects permanently. The store's own cache (60 s) can show a renamed page at its old address for up to a minute.

### `GET /api/v1/contributors/:slug/also-like`

Readers also like, on an author's page: `{ authors: { slug, name, nameUr, photoPath }[] }`, up to 8. These are the
other authors whose books this author's customers bought in counted sales: confirmed or completed orders that weren't
refused at the door or refunded, the same sales the bestsellers count. Customers are phone numbers. An author shows
only once at least two different customers bought from both (`MIN_PAIRING_CUSTOMERS`), so no one's basket can be read
off the page. Most customers first, then the most recent sale, then by name. Only authors with a page of their own.
`404` like `GET /api/v1/contributors/:slug` (no redirect from an old slug: the page calls it with the current one).

### `GET /api/v1/cards?slugs=a,b,c`

Cards (`WorkCard`, as in listings) for up to 50 books, in the order asked: a guest's wishlist page. Books shoppers can't
see, and anything that isn't a book address, are left out; more than 50 gives none. `{ items }`.

### `GET /api/v1/works/:slug/reviews?sort=newest|highest|lowest&page=`

A book's published reviews, 10 a page: `{ summary: { count, average, stars }, items, sort, page, pageCount }`. `stars`
counts the reviews giving 5, 4, 3, 2 and 1 stars, in that order; `average` has one decimal place (null without any).
Each review: `{ id, rating, title, body, name, city, edition: { format, languageCode }, date, reply }`, where `name` is
the reviewer's first name and `city` the one the book was delivered to; never their full name, number or order. `404`
for a book shoppers can't see.

### `GET /api/v1/works/:slug`

One book: `{ slug, title, titleUr, description, originalLanguage, contributors, editions, original, translations,
categories, breadcrumb, series }`. `editions` are all active editions (buyable first, then the default, then the
cheapest), each with
publisher, details, price, availability and edition-level contributors (such as the translator). `original` and
`translations` link a translation and its original. `404` when the book is unknown, inactive, has no active edition,
or is only in hidden categories. A book's old address (staff changed it) is `301` with `Location:
/api/v1/works/<new slug>` and `{ error: { code: 'MOVED', message, slug } }`; the store's book page redirects
permanently (308) to the new address.

### `GET /api/v1/works/:slug/also-bought`

Books bought with this one, from counted sales and only once at least two different customers made the pairing (as
`GET /api/v1/contributors/:slug/also-like`): `{ alsoBought, together }`, both `WorkCard[]` as in listings.
- `alsoBought`, Readers also bought on the book page: up to 6, bought by this book's customers in any of their orders.
- `together`, the Added sheet's Often bought together: up to 3, in the same orders as this book, and only books that
  can be ordered now (`canBuy`).

Both are ordered by most customers, then the most recent sale, then by title. They leave out books shoppers can't see,
and the book's own family (its original and translations), which its page lists as editions. Both are empty until
orders make pairings. `404` for an unknown or hidden book.
