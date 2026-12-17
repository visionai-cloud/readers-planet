# syntax=docker/dockerfile:1
# Images are built in CI, never on the VPS (docs/ARCHITECTURE.md §4). Targets: api, worker, web, migrate.
# Node 24.24.0 is a security release published 2026-12-07; see the PR that added this line.
ARG NODE_IMAGE=node:24.24.0-alpine3.24

FROM ${NODE_IMAGE} AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true TURBO_TELEMETRY_DISABLED=1 NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
WORKDIR /repo

# Install every workspace's dependencies once; the lockfile layer is cached until it changes.
FROM base AS deps
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
RUN pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile

# ── API ──────────────────────────────────────────────────────────────────────
# The bundle (tsup) contains the workspace code and every npm dependency, so no node_modules ship.
FROM deps AS api-build
RUN pnpm turbo run build --filter=@rp/api

FROM ${NODE_IMAGE} AS api
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4000
WORKDIR /app
COPY --from=api-build --chown=node:node /repo/apps/api/dist ./dist
USER node
EXPOSE 4000
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4000/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "--enable-source-maps", "dist/server.mjs"]

# ── Worker (background jobs: pg-boss) ─────────────────────────────────────────
# The same bundle as the API, started at its other entry point. It serves no HTTP; Docker restarts it if it exits.
FROM ${NODE_IMAGE} AS worker
ENV NODE_ENV=production
WORKDIR /app
COPY --from=api-build --chown=node:node /repo/apps/api/dist ./dist
USER node
CMD ["node", "--enable-source-maps", "dist/worker.mjs"]

# ── Migrations (one-off: applies pending Prisma migrations, then exits) ──────
FROM deps AS migrate
WORKDIR /repo/packages/db
RUN pnpm exec prisma generate
CMD ["pnpm", "exec", "prisma", "migrate", "deploy"]

# ── Web ──────────────────────────────────────────────────────────────────────
FROM deps AS web-build
# Pages stay noindex unless the production build sets this to true.
ARG ALLOW_INDEXING=false
ENV ALLOW_INDEXING=${ALLOW_INDEXING}
# The covers bucket's public URL, baked into the web build (next.config.ts); setting it at runtime has no effect.
ARG COVERS_BASE_URL=
ENV COVERS_BASE_URL=${COVERS_BASE_URL}
# Error tracking in the browser (Sentry), baked into the build like the covers URL; unset, no Sentry code is loaded.
# The server side reads SENTRY_DSN at runtime.
ARG NEXT_PUBLIC_SENTRY_DSN=
ARG NEXT_PUBLIC_SENTRY_ENVIRONMENT=production
ENV NEXT_PUBLIC_SENTRY_DSN=${NEXT_PUBLIC_SENTRY_DSN} NEXT_PUBLIC_SENTRY_ENVIRONMENT=${NEXT_PUBLIC_SENTRY_ENVIRONMENT}
RUN mkdir -p apps/web/public && pnpm turbo run build --filter=@rp/web

FROM ${NODE_IMAGE} AS web
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=web-build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=web-build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=web-build --chown=node:node /repo/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "apps/web/server.js"]
