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
| `pnpm db:seed` | Seed owner + business |
| `pnpm smoke` | Full-stack smoke (needs compose) |

## Seed (local)

```bash
pnpm db:seed
```

Login fixtures (`pnpm db:seed`):

| Role | Email | Password |
|------|-------|----------|
| Platform `SUPER_ADMIN` | `admin@example.com` | `password123` |
| Shop `OWNER` | `owner@example.com` | `password123` |

Platform admin can list all businesses: `GET /v1/admin/businesses`.

## WhatsApp + AI tools (Phase 4)

Webhook: `GET|POST /v1/whatsapp/webhook` (Meta Cloud API). Set optional `WHATSAPP_*` vars in `.env` (see `.env.example`). Map each business with `whatsappPhoneNumberId` (seed via `SEED_WHATSAPP_PHONE_NUMBER_ID`).

Inbound texts create customer + conversation + message, then the AI orchestrator replies via tools (catalogue, cart, checkout, order status, human hand-off). Default `AI_PROVIDER=mock` needs no API key (keyword/commands for local + CI). The `openai` slot is reserved for a later integration PR — see `.env.example`.

## Health

With the app running: `GET /v1/health` → `{ "status": "ok" }`.
