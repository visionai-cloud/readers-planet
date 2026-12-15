# readers-planet

Online bookstore for Pakistan: cash on delivery, JazzCash, Easypaisa and bank transfer, with
prices in PKR.

- Architecture and delivery plan: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Branching, commits and review rules: [CONTRIBUTING.md](CONTRIBUTING.md)
- API reference: [docs/API.md](docs/API.md)

- Design screens (open in a browser): [design/index.html](design/index.html)
- Design system (colours, type, spacing, accessibility): [design-system/readers-planet/MASTER.md](design-system/readers-planet/MASTER.md)

## Development

Requirements: Node 24 LTS (22.12 or later works), pnpm 11 (`corepack enable` picks the pinned version), Docker.

```sh
pnpm install
cp .env.example .env               # local values; never commit .env
docker compose up -d postgres      # Postgres 17 on localhost:56432
pnpm --filter @rp/db migrate:deploy
pnpm --filter @rp/db seed          # sample catalog; refuses non-local databases
pnpm test        # unit and integration tests in every workspace
pnpm lint
pnpm typecheck
pnpm format      # Prettier; CI runs format:check
pnpm e2e         # Playwright against the production web build (first time: pnpm --filter @rp/web exec playwright install chromium)
```

Full local stack, the same shape as production (Caddy → web + api, migrations, Postgres):

```sh
docker compose up --build          # http://localhost:8080 (site) and http://localhost:8080/api/health
docker compose down                # stop; add -v to also delete the local database
```

Workspaces:

| Path | What |
|---|---|
| `packages/shared` | Pure helpers shared by web and API: money in paisa, Pakistani mobile numbers, ISBN, slugs |
| `packages/db` | Prisma 7 schema, migrations, client (`createPrismaClient`) and sample seed |
| `apps/api` | Fastify API. `pnpm --filter @rp/api dev` serves it on http://localhost:4000 (`GET /api/health`) |
| `apps/web` | Next.js storefront and admin. `pnpm --filter @rp/web dev` serves it on http://localhost:3000 and forwards `/api` to the API |

Schema changes: edit `packages/db/prisma/schema.prisma`, then `pnpm --filter @rp/db migrate --create-only --name <change>`,
add any SQL rules and the RLS line for new tables to the migration, and cover them in `packages/db/test/`.
Database tests create their own `readers_planet_test_<run>` database and drop it afterwards.

pnpm refuses package versions published in the last 14 days (`minimumReleaseAge` in `pnpm-workspace.yaml`).
CI (`.github/workflows/ci.yml`) runs format, lint, typecheck and tests on every PR into `develop` or `prod`.
