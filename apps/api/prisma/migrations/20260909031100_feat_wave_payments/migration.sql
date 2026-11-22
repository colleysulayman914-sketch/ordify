-- Phase 5: Wave payment sessions
CREATE TYPE "payment_provider" AS ENUM ('WAVE');
CREATE TYPE "payment_session_status" AS ENUM ('PENDING', 'PAID', 'FAILED', 'CANCELLED', 'EXPIRED');

CREATE TABLE "payments" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "order_id" UUID NOT NULL,
    "provider" "payment_provider" NOT NULL DEFAULT 'WAVE',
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

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "payments_order_id_key" ON "payments"("order_id");
CREATE UNIQUE INDEX "payments_session_id_key" ON "payments"("session_id");
CREATE UNIQUE INDEX "payments_client_reference_key" ON "payments"("client_reference");
CREATE UNIQUE INDEX "payments_webhook_event_id_key" ON "payments"("webhook_event_id");
CREATE INDEX "payments_status_expires_idx" ON "payments"("status", "expires_at");

ALTER TABLE "payments" ADD CONSTRAINT "payments_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payments" ADD CONSTRAINT "payments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
