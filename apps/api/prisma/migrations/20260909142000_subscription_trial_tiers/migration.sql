-- Subscription tiers, trial, and annual billing

CREATE TYPE "subscription_plan_tier" AS ENUM ('STARTER', 'BUSINESS', 'ENTERPRISE');
CREATE TYPE "billing_interval" AS ENUM ('MONTHLY', 'ANNUAL');

ALTER TYPE "subscription_status" ADD VALUE 'TRIALING' BEFORE 'ACTIVE';

ALTER TABLE "business_subscriptions"
  ADD COLUMN "plan_tier" "subscription_plan_tier" NOT NULL DEFAULT 'STARTER',
  ADD COLUMN "billing_interval" "billing_interval",
  ADD COLUMN "trial_ends_at" TIMESTAMPTZ(6);

ALTER TABLE "subscription_payments"
  ADD COLUMN "billing_interval" "billing_interval";
