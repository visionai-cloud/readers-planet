# Readers Planet

Online bookstore for Pakistan: cash on delivery first, then JazzCash, Easypaisa and bank transfer. Prices in PKR.
Status: **Phase 1 (foundation) done**, except the VPS, Cloudflare and deploy pipeline, which wait for the server.
**Phase 2 (catalog)** is next. Designs: `design/index.html`. Design system: `design-system/readers-planet/MASTER.md`.

Read before working:
- `docs/ARCHITECTURE.md`: stack, data model, flows, phases. Agreed decisions; change them only through a PR.
- `CONTRIBUTING.md`: branching, commits, definition of done.
- `research/findings.md`: competitor study (Readings, Liberty, OBO, Paramount, Saeed, Bukhari, Link Shop, …).

## Git and GitHub

- `develop` is the default and integration branch. `prod` is production. `main` is legacy; leave it alone.
- Work on `feat/*`, `fix/*`, `chore/*`, `docs/*` branches cut from an up-to-date `develop`. Open a PR into `develop`.
  Releases are PRs from `develop` to `prod`.
- `.claude/hooks/guard-git-push.sh` blocks Claude from pushing to `develop`/`prod`/`main`, deleting them, and
  force-pushing anything. Don't work around it. To bring a branch up to date, merge `develop` into it;
  don't rebase and force-push.
- Run gh as the repo owner without switching the machine's active account:
  `GH_TOKEN=$(gh auth token -u visionai-cloud) gh …`. Commits use the repo-local identity
  (`visionai-cloud`); check `git config user.email` before the first commit in a new clone.
- Conventional Commits: `feat(orders): …`, `fix(payments): …`.
- Never merge a PR unless the user asks in this conversation.

## Engineering standards

- Treat this as production work. Every change ships with the right tests:
  - Pure functions get unit tests written first (Vitest).
  - Every API route gets integration tests with no login, as a customer, and as an admin, against real Postgres.
  - User-visible flows get a Playwright test.
  - A bug fix comes with a regression test that fails before the fix.
- Money is stored as integer **paisa** everywhere and shown as PKR (`Rs 1,095`). Never use floats for money.
  Never show foreign-currency list prices to shoppers.
- Never read, print or commit `.env*` files or secrets. Reads are denied in `.claude/settings.json`.
- Pin dependency versions. Don't add a dependency released in the last two weeks without a reason in the PR.
- Planned stack (Phase 1 creates it): pnpm + Turborepo; `apps/web` Next.js (standalone);
  `apps/api` Fastify + Prisma; Supabase Postgres + Storage; pg-boss; Docker Compose + Caddy on one VPS behind Cloudflare.

## Supabase

- `.mcp.json` registers the Supabase MCP server for project `rotfbyymlhdbsdeqovxh`. Each person authenticates once:
  run `claude` in a regular terminal (not the IDE extension), open `/mcp`, pick `supabase`, then Authenticate.
- The MCP server can change the database, functions and branches. Use its read tools freely (`search_docs`,
  `list_tables`, `get_advisors`, `get_logs`). Ask in chat before anything that writes: SQL that changes data or
  schema, migrations, branch merges or resets, Edge Function deploys.
- Prisma owns the schema (`packages/db`). Schema changes are Prisma migrations, reviewed in a PR. Don't use
  `apply_migration`, DDL through `execute_sql`, or `supabase db pull`; this overrides the `supabase` skill.
- Browsers never talk to Supabase's Data API; the API reaches Postgres through Prisma. Enable RLS on every table
  in `public` with no `anon`/`authenticated` policies, so the Data API exposes nothing.
- Storage: book covers in a public bucket; bank receipts and print files in private buckets, served through
  short-lived signed URLs from the API. The service-role key stays on the server.
- Skills: `supabase` for Supabase platform work (Auth, Storage, MCP, debugging, security checklist);
  `supabase-postgres-best-practices` before writing schema, indexes or queries.

## UI/UX work

Vendored skills live in `.claude/skills/`; see `THIRD_PARTY.md` for sources and local changes. Use them in this order:

1. **`ui-ux-pro-max`**: the design system is recorded in `design-system/readers-planet/MASTER.md` (palette with
   contrast ratios, type, spacing, motion, Urdu rules, shadcn mapping). Follow it; change it through a PR. Use the
   skill's `--domain` and `--stack nextjs` / `--stack shadcn` searches for specific questions.
2. **`frontend-design`**: visual direction and composition for each page, within that design system.
3. **`shadcn`**: build with shadcn/ui components. Run the CLI pinned in `apps/web`, never `@latest`.
4. **`composition-patterns`** and **`react-best-practices`**: component APIs and performance while coding.
5. **`apple-design`**: interaction feel only. Use it for the cart drawer, mobile filter sheet,
   cover-gallery swipe, press feedback, and add-to-cart/stock feedback.
   - Use its spring, gesture and reduced-motion guidance.
   - Its typography and translucent-material advice gives way to our design system and the performance budget:
     no `backdrop-filter` blur on large or always-visible surfaces, because it's costly on low-end Android.
   - Adding an animation library such as Motion needs a bundle-size check in the PR; prefer CSS for simple transitions.
6. **`web-design-guidelines`**: audit every UI PR before asking for review. Fix or justify each finding.

Design rules from the competitor research:
- **UX benchmark: Readings** (readings.com.pk). Keep from it:
  - search for keyword, title, author, ISBN or publisher
  - homepage "shelves" (New Releases, Bestsellers, Coming Soon / Pre-order, Urdu, …), each with View All
  - two-tap category menus on mobile
  - stock states: In stock, Pre-order with expected date, Available in N weeks on order, Out of stock with notify-me
  - Request a Book and a full help footer. Bank Card Discounts wait for a card gateway: not in v1 (docs/ARCHITECTURE.md §2)
  - fix its weak spots: unlabelled cart icon, too many price lines, slow mobile pages, client-only rendering
- **Trust and delivery messaging: OBO** (onlinebooksoutlet.com). Show real review counts, COD nationwide,
  the free-delivery threshold and WhatsApp support near the decision points.
- **Mobile first.** Price and Add to Cart must be visible on the first mobile screen of a product page.
  No entry popups.
- **Performance budget** for catalog pages on mobile (Lighthouse, slow 4G): LCP < 2.5 s, CLS < 0.1, TBT < 200 ms,
  under 1 MB transferred. Server-render catalog pages, with JSON-LD for Book/Product and BreadcrumbList.
  No competitor tested scores above 60 on mobile performance; that gap is our advantage.
- **Never invent store facts in UI copy or mockups:** prices, stock, review counts, delivery times, return terms.
  Use clearly marked sample data, or the real policy once the client provides it.
- **Clear policies win.** Most competitors offer no returns, or 24-hour complaint windows; OBO offers 7-day returns.
  Wait for the client's actual returns policy before writing return copy.

## Research conventions

- Raw outputs (screenshots, Lighthouse JSON, HTML) go in `research/raw/`, which is git-ignored.
  Write conclusions into `research/findings.md`.
- Capture competitor pages with `research/scripts/capture.py` (Playwright Chromium, headless).
  Don't drive the user's own Chrome. Readings resets HTTP/2 connections from Chromium,
  so the script launches with `--disable-http2`.
- Lighthouse: pinned version, run from Pakistan (the user's network is in Lahore), with method and date
  recorded next to the numbers.
