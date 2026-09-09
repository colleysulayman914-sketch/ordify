# commerce_api

NestJS 11 commerce backend — layered as bootstrap → composition root → `src/common/` → `src/modules/*`.

## Setup

```bash
pnpm install
cp .env.example .env
docker compose up -d
pnpm start:dev
```

Local Postgres is on host port **5433**; Redis on **6379**. See `.env.example` for `DATABASE_URL` / Redis values.

## Scripts

| Command | Purpose |
|---------|---------|
| `pnpm start:dev` | Watch mode |
| `pnpm build` | Compile |
| `pnpm test` | Unit tests |
| `pnpm test:e2e` | E2E tests |
| `pnpm lint` | oxlint |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm db:migrate` | Prisma migrate (dev) |

## Health

With the app running: `GET /health` → `{ "status": "ok" }` (with versioning: `/v1/health`).
