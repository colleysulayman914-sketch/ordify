# commerce_api

Ordify commerce monorepo — NestJS API (`apps/api`) and Next.js business dashboard (`apps/web`).

## Layout

```text
apps/api   NestJS 11 API + Prisma
apps/web   Next.js marketing site + business dashboard
```

## Setup

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.local.example apps/web/.env.local
docker compose up -d
pnpm db:migrate && pnpm db:seed
pnpm dev
```

- API: http://localhost:3000
- Web dashboard (`apps/web`): http://localhost:3001

Local Postgres is on host port **5433**; Redis on **6379**. See `apps/api/.env.example` for `DATABASE_URL` / Redis values.

## Scripts

Root scripts delegate to workspace packages via `pnpm --filter`.

| Command | Purpose |
|---------|---------|
| `pnpm dev` | API + Next.js web (ports 3000 + 3001) |
| `pnpm dev:api` | API watch mode only |
| `pnpm dev:web` | Next.js dashboard only |
| `pnpm build` | Compile API |
| `pnpm build:web` | Production build of `apps/web` |
| `pnpm test` | API unit tests |
| `pnpm test:e2e` | API E2E tests |
| `pnpm lint` | oxlint (API) |
| `pnpm typecheck` | Typecheck all packages |
| `pnpm db:migrate` | Prisma migrate (dev) |
| `pnpm db:seed` | Seed owner + business |
| `pnpm smoke` | Full-stack smoke (needs compose) |

## Seed (local)

```bash
pnpm db:seed
```

Login fixtures (`pnpm db:seed`; emails/password from `apps/api/.env`):

| Role | Email | Password |
|------|-------|----------|
| Platform `SUPER_ADMIN` | `SEED_ADMIN_EMAIL` (default `admin@example.com`) | `SEED_PASSWORD` |
| Shop `OWNER` | `SEED_OWNER_EMAIL` (default `owner@example.com`) | `SEED_PASSWORD` |

Platform admin can list all businesses: `GET /v1/admin/businesses`.

## WhatsApp + AI tools (Phase 4)

Webhook: `GET|POST /v1/whatsapp/webhook` (Meta Cloud API). Set optional `WHATSAPP_*` vars in `apps/api/.env` (see `apps/api/.env.example`). Map each business with `whatsappPhoneNumberId` (seed via `SEED_WHATSAPP_PHONE_NUMBER_ID`).

Inbound texts create customer + conversation + message, then the AI orchestrator replies via tools (catalogue, cart, checkout, order status, human hand-off). Default `AI_PROVIDER=mock` needs no API key (keyword/commands for local + CI). Set `AI_PROVIDER=anthropic` and `ANTHROPIC_API_KEY` to reply with Claude (default model `claude-haiku-5-5`, override with `ANTHROPIC_MODEL`) — see `apps/api/.env.example`.

## Modem Pay

Webhook: `POST /v1/payments/modem/webhook` (`x-modem-signature`, HMAC-SHA512 of the raw body). Set `MODEM_SECRET_KEY=test-mock-token` for local/CI (no calls to `api.modempay.com`). Amounts sent to Modem Pay are dalasis, not cents.

Checkout creates a pending payment and texts an Ordify link (`WEB_APP_URL/pay/:paymentId`). The customer enters a mobile-money network and a 9-digit number on that page. Mark paid **only** via signed webhook (`charge.succeeded`), which runs inventory SALE in the same DB transaction. A timed-out charge is not sent again. Pending sessions expire after `PAYMENT_SESSION_TTL_MINUTES` (default 30) and RELEASE reserved stock.

## Platform subscription

New businesses get a **7-day Starter trial**, then need a **999 GMD/month** Business subscription for commerce features (products, orders, cart, inventory, WhatsApp AI).

- `GET /v1/businesses/:businessId/subscription` — status and billing period
- `POST /v1/businesses/:businessId/subscription/checkout` — owner-only Ordify checkout (`interval`, `network`, `accountNumber`)

Subscription payments use the same Modem webhook (`metadata.client_reference` prefix `sub:`). Configure `SUBSCRIPTION_*` vars in `apps/api/.env`.

## Business web dashboard (Phase 7)

Next.js app in `apps/web` — landing page, auth, business management, subscription paywall, products/categories/inventory.

Platform **admin** UI (`SUPER_ADMIN`) is planned as a separate Next.js app under `apps/admin` (not implemented yet).

## Health

With the app running: `GET /v1/health` → `{ "status": "ok" }`.
