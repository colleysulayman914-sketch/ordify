# commerce_api

NestJS 11 commerce backend — layered as bootstrap → composition root → `src/common/` → `src/modules/*`.

## Setup

```bash
pnpm install
cp .env.example .env
cp apps/web/.env.local.example apps/web/.env.local
docker compose up -d
pnpm db:migrate && pnpm db:seed
pnpm dev
```

- API: http://localhost:3000
- Web dashboard (`apps/web`): http://localhost:3001

Local Postgres is on host port **5433**; Redis on **6379**. See `.env.example` for `DATABASE_URL` / Redis values.

## Scripts

| Command | Purpose |
|---------|---------|
| `pnpm dev` | API + Next.js web (ports 3000 + 3001) |
| `pnpm dev:api` | API watch mode only |
| `pnpm dev:web` | Next.js dashboard only |
| `pnpm start:dev` | API watch mode |
| `pnpm build:web` | Production build of `apps/web` |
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

## Wave payments (Phase 5)

Webhook: `POST /v1/payments/wave/webhook` (Wave Checkout). Set optional `WAVE_*` vars in `.env`. Use `WAVE_API_KEY=test-mock-token` for local/CI (no calls to `api.wave.com`).

Checkout creates a payment session, sets `paymentStatus=PENDING`, returns `payment.launchUrl`, and (when WhatsApp is configured) texts the customer the link. Mark paid **only** via signed webhook (`checkout.session.completed`) which runs inventory SALE in the same DB transaction. Pending sessions expire after `PAYMENT_SESSION_TTL_MINUTES` (default 30) and RELEASE reserved stock.

## Platform subscription

Businesses must pay a **999 GMD/month** platform fee before using commerce features (products, orders, cart, inventory, WhatsApp AI). No free trial.

- `GET /v1/businesses/:businessId/subscription` — status and billing period
- `POST /v1/businesses/:businessId/subscription/checkout` — owner-only Wave checkout link

Subscription payments use the same Wave webhook (`client_reference` prefix `sub:`). Configure `SUBSCRIPTION_*` vars in `.env` (defaults: 99900 cents / GMD / 30-day period).

## Business web dashboard (Phase 7)

Next.js app in `apps/web` — landing page, auth, business management, subscription paywall, products/categories/inventory.

Platform **admin** UI (`SUPER_ADMIN`) is planned as a separate Next.js app under `apps/admin` (not implemented yet).

## Health

With the app running: `GET /v1/health` → `{ "status": "ok" }`.
