# API reference

Base path `/api`. Errors always look like `{ "error": { "code", "message", "issues"? } }`; `issues` lists failing
fields on `400 VALIDATION_FAILED`. Prices are integer paisa. Request and response types: `packages/shared`.

## Health

`GET /api/health`: `200 { status: "ok", version, checks: { database: "ok" } }`, or `503` when the database is down.
Never cached.

## Catalog (public, `cache-control: public, max-age=60`)

### `GET /api/v1/categories`

The active category tree. Each node: `{ path, name, nameUr, workCount, children }`. `workCount` counts visible books
in the category or anything under it, each book once. Categories and counts are cached in-process for 60 s, so a count
can trail a listing's live `total` by up to a minute after a catalog edit.

### `GET /api/v1/works`

Books, one card per book. Query (all optional; schema `listQuerySchema` in `@rp/shared/catalog-query`). Lists accept
comma-separated values, repeated keys, or both; blank values (`?priceMax=`) count as not set:

| Param | Example | Meaning |
|---|---|---|
| `category` | `fiction/classics` | Category path; includes everything under it. Unknown or hidden → `404` |
| `author` | `james-clear` | Contributor slug (authors and other roles on the work) |
| `language` | `en,ur,pa-Arab` | Edition language codes (BCP 47) |
| `format` | `PAPERBACK,HARDCOVER` | Edition formats |
| `availability` | `in_stock,on_order` | `in_stock`, `on_order`, `preorder`, `out_of_stock` |
| `publisher` | `sample-publisher-a` | Publisher slugs |
| `priceMin`, `priceMax` | `50000` | Paisa, compared with the price the shopper pays (sale price if any) |
| `sort` | `newest` | `newest` (default), `bestselling` (copies in confirmed or completed orders in 90 days, excluding refused and refunded), `price_asc`, `price_desc`, `title` |
| `page`, `pageSize` | `2`, `24` | Page 1–500; 1–48 per page (default 24). Past the last page → `404` |
| `facets` | `false` | Skip the filter counts (`facets: null`), for shelves that only need a few books |

Response: `{ items, total, page, pageSize, pageCount, facets, category? }`.
- Each item: `{ slug, title, titleUr, authors, editionCount, edition }`. `edition` is the best edition matching the
  filters: one that can be bought first, then the default, then the cheapest. It has `price` (`pricePaisa`, and
  `wasPaisa` / `percentOff` when on sale; the percentage is rounded down) and `availability` (`state`, `canBuy`,
  `etaDays` or `releaseDate`).
- `facets.language|format|availability|publisher`: `[{ value, count, label? }]`. Each facet counts as if its own
  filter were not applied, so other values stay visible after one is picked.
- `category` (when filtering by one): `{ path, name, nameUr, breadcrumb, children[{ path, name, nameUr, workCount }] }`.

Page numbers rather than cursors: category pages need stable `?page=N` URLs for shoppers and search engines, and
categories hold at most a few thousand books, so the skipped rows stay cheap.

### `GET /api/v1/works/:slug`

One book: `{ slug, title, titleUr, description, originalLanguage, contributors, editions, original, translations,
categories, breadcrumb, series }`. `editions` are all active editions (buyable first, then the default, then the
cheapest), each with
publisher, details, price, availability and edition-level contributors (such as the translator). `original` and
`translations` link a translation and its original. `404` when the book is unknown, inactive, has no active edition,
or is only in hidden categories.
