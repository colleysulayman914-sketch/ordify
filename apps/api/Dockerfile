# Ordify API (apps/api) — production image.
#
# Build from the REPOSITORY ROOT (the pnpm workspace lives there):
#   docker build -f apps/api/Dockerfile -t ordify-api .
#
# On Render: Dockerfile Path = ./apps/api/Dockerfile, Docker Build Context
# Directory = . (repo root), Root Directory = empty.

ARG NODE_VERSION=22.14.0

# ─── Build ────────────────────────────────────────────────────────────────────
FROM node:${NODE_VERSION}-slim AS build
WORKDIR /app

# Prisma's CLI needs OpenSSL; corepack provides the pinned pnpm.
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
RUN corepack enable

# Install dependencies first so this layer is cached between code changes.
# Every workspace manifest is copied so the frozen lockfile matches.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
# The API's postinstall runs `prisma generate`, which needs the schema.
COPY apps/api/prisma apps/api/prisma
COPY apps/api/prisma7.config.ts apps/api/
RUN pnpm install --frozen-lockfile --filter commerce_api...

COPY apps/api apps/api
RUN pnpm --filter commerce_api build

# ─── Run ──────────────────────────────────────────────────────────────────────
FROM node:${NODE_VERSION}-slim AS run
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /app /app
WORKDIR /app/apps/api
USER node

# Render provides PORT; the app reads it (default 3000).
EXPOSE 3000

# Apply pending migrations when a direct database URL is configured (Neon:
# DIRECT_URL = the non-pooled connection string), then start the compiled app.
# `node dist/main.js` — not `nest start`, which recompiles TypeScript at boot
# and runs out of memory on small instances.
CMD ["sh", "-c", "if [ -n \"$DIRECT_URL\" ]; then node_modules/.bin/prisma migrate deploy; fi && exec node dist/main.js"]
