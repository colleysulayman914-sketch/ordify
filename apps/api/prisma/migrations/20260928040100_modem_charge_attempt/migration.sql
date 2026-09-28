-- CreateEnum
CREATE TYPE "charge_attempt" AS ENUM ('IDLE', 'SUBMITTING', 'UNKNOWN', 'CHARGED');

-- AlterTable
ALTER TABLE "payments" ADD COLUMN "charge_state" "charge_attempt" NOT NULL DEFAULT 'IDLE';
ALTER TABLE "payments" ALTER COLUMN "provider" SET DEFAULT 'MODEM';

ALTER TABLE "subscription_payments" ADD COLUMN "charge_state" "charge_attempt" NOT NULL DEFAULT 'IDLE';
