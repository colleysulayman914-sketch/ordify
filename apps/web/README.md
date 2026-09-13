# commerce_web

Next.js marketing site and business dashboard for Ordify. Runs on port **3001**.

## Setup

From the monorepo root:

```bash
pnpm install
cp apps/web/.env.local.example apps/web/.env.local
pnpm dev:web
```

Or run API + web together: `pnpm dev`

- Web: http://localhost:3001
- API (required for dashboard): http://localhost:3000 — see `apps/api/.env.example`

Set `NEXT_PUBLIC_API_URL` in `.env.local` if the API is not at `http://localhost:3000/v1`.
