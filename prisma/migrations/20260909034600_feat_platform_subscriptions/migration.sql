-- Platform subscription billing (999 GMD/month)
CREATE TYPE "subscription_status" AS ENUM ('PENDING', 'ACTIVE', 'EXPIRED', 'CANCELLED');

CREATE TABLE "business_subscriptions" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "status" "subscription_status" NOT NULL DEFAULT 'PENDING',
    "amount_cents" INTEGER NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "current_period_start" TIMESTAMPTZ(6),
    "current_period_end" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "business_subscriptions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "business_subscriptions_business_id_key" ON "business_subscriptions"("business_id");

CREATE TABLE "subscription_payments" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "subscription_id" UUID NOT NULL,
    "session_id" VARCHAR(128),
    "client_reference" VARCHAR(255) NOT NULL,
    "launch_url" VARCHAR(2048),
    "amount_cents" INTEGER NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "status" "payment_session_status" NOT NULL DEFAULT 'PENDING',
    "webhook_event_id" VARCHAR(128),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "subscription_payments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "subscription_payments_session_id_key" ON "subscription_payments"("session_id");
CREATE UNIQUE INDEX "subscription_payments_client_reference_key" ON "subscription_payments"("client_reference");
CREATE UNIQUE INDEX "subscription_payments_webhook_event_id_key" ON "subscription_payments"("webhook_event_id");
CREATE INDEX "subscription_payments_status_expires_idx" ON "subscription_payments"("status", "expires_at");

ALTER TABLE "business_subscriptions" ADD CONSTRAINT "business_subscriptions_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "subscription_payments" ADD CONSTRAINT "subscription_payments_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "business_subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill pending subscriptions for existing businesses
INSERT INTO "business_subscriptions" ("id", "business_id", "status", "amount_cents", "currency", "created_at", "updated_at")
SELECT gen_random_uuid(), b."id", 'PENDING', 99900, 'GMD', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "businesses" b
WHERE NOT EXISTS (
  SELECT 1 FROM "business_subscriptions" s WHERE s."business_id" = b."id"
);
