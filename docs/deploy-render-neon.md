# Deploying the API: Render + Neon

The API (`apps/api`) runs on **Render**, its database on **Neon** (Postgres), and the
job queue on **Render Key Value** (Redis). The dashboard is already on Vercel at
https://web-gamma-nine-bzkkt7qhre.vercel.app.

```
Vercel (apps/web) ──HTTPS──▶ Render web service (apps/api) ──▶ Neon Postgres
                                     │
                                     └──▶ Render Key Value (Redis, job queue)
Meta WhatsApp webhooks ──HTTPS──▶ Render web service /v1/whatsapp/webhook
```

## 1. Create the Neon database

1. Sign up at neon.tech and create a project. Pick region **AWS Europe Central (Frankfurt)**
   (same area as the Render service), Postgres 16 or newer.
2. On the project dashboard click **Connect**. Copy two connection strings for the
   `neondb` database (or one you create):
   - **Pooled** (toggle "Connection pooling" on; the host contains `-pooler`) → this is `DATABASE_URL`.
   - **Direct** (pooling off) → this is `DIRECT_URL`. Migrations need it.
   Both start with `postgresql://` and end with `?sslmode=require`. Keep `sslmode=require`.

## 2. Create the Render services from the blueprint

1. Push this branch and merge it, so `render.yaml` is on the branch Render will deploy.
2. In the Render dashboard: **New → Blueprint**, connect the GitHub repo, pick the branch.
3. Render reads `render.yaml` and proposes two resources:
   - `ordify-api`: the web service
   - `ordify-redis`: Key Value (Redis) for the job queue, wired in automatically as `REDIS_URL`
4. It asks for the values marked `sync: false`:

| Variable | Value |
|---|---|
| `DATABASE_URL` | Neon **pooled** connection string |
| `DIRECT_URL` | Neon **direct** connection string |
| `ANTHROPIC_API_KEY` | Your Claude API key (or set `AI_PROVIDER=mock` to start without it) |
| `MODEM_SECRET_KEY`, `MODEM_WEBHOOK_SECRET` | From your Modem Pay dashboard |
| `WHATSAPP_APP_SECRET`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_BUSINESS_ACCOUNT_ID` | From Meta, once your Meta app is ready (leave empty until then) |
| `WHATSAPP_TWO_STEP_PIN` | Any 6 digits you choose (or leave empty until WhatsApp is set up) |

   `JWT_SECRET`, `JWT_REFRESH_SECRET` and `WHATSAPP_VERIFY_TOKEN` are generated for you.
5. Click **Apply**. The first deploy installs dependencies, builds, runs the database
   migrations against Neon, and starts the API. Watch the **Logs** tab; the startup
   banner shows the database host and Redis host it connected to.
6. When it's live, open `https://<your-service>.onrender.com/v1/health`. It should return 200.

### Already created the web service by hand?

Use these settings (Render → the service → **Settings**):

| Setting | Value |
|---|---|
| Language / Runtime | **Docker** |
| Root Directory | *(empty)* |
| Dockerfile Path | `./apps/api/Dockerfile` |
| Docker Build Context Directory | `.` |
| Docker Command | *(empty: the Dockerfile's command runs migrations, then the app)* |
| Health Check Path | `/v1/health` |

The image starts with `node dist/main.js`. Don't use `pnpm start` / `nest start` on a server:
it recompiles TypeScript at boot and runs out of memory on small instances.

> Plan: the blueprint uses **Starter** for the API. The free plan works for trying it out,
> but it sleeps after ~15 minutes idle: the first WhatsApp message then waits for the
> service to wake, and background jobs (AI replies, payment expiry) pause. Check Render's
> pricing page for current prices.

## 3. Point the dashboard at the API

In Vercel → the web project → **Settings → Environment Variables**:

- `NEXT_PUBLIC_API_URL` = `https://<your-service>.onrender.com/v1`

Redeploy the web project (Next.js reads `NEXT_PUBLIC_*` at build time). Then register on
https://web-gamma-nine-bzkkt7qhre.vercel.app/register to check signup works end to end.

`CORS_ORIGINS` and `WEB_APP_URL` on Render are already set to the Vercel URL in
`render.yaml`. If the dashboard moves to another domain, update both.

## 4. Connect WhatsApp (when Meta is ready)

In the Meta app → **WhatsApp → Configuration**:

- Callback URL: `https://<your-service>.onrender.com/v1/whatsapp/webhook`
- Verify token: the generated `WHATSAPP_VERIFY_TOKEN` (Render → ordify-api → Environment)
- Subscribe to the `messages` field.

Then fill in the remaining `WHATSAPP_*` variables on Render; it redeploys automatically.

## Day-to-day

- **Deploys:** every push to the deploy branch that touches `apps/api` redeploys the API.
  Migrations run automatically on start.
- **Database changes:** create migrations locally as usual (`pnpm db:migrate`), commit them,
  and deploy; Render applies them with `prisma migrate deploy` against `DIRECT_URL`.
- **Platform admin account:** register normally, then promote yourself in Neon's SQL editor:
  `UPDATE users SET platform_role = 'SUPER_ADMIN' WHERE email = 'you@example.com';`
- **Logs:** Render → ordify-api → Logs. **Database:** Neon console → Tables / SQL Editor.
