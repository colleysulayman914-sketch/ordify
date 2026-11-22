-- CreateEnum
CREATE TYPE "whatsapp_connection_status" AS ENUM ('NOT_STARTED', 'CODE_SENT', 'CONNECTED');

-- AlterTable
ALTER TABLE "businesses" ADD COLUMN     "whatsapp_connected_at" TIMESTAMPTZ(6),
ADD COLUMN     "whatsapp_country_code" VARCHAR(4),
ADD COLUMN     "whatsapp_display_name" VARCHAR(255),
ADD COLUMN     "whatsapp_phone_number" VARCHAR(20),
ADD COLUMN     "whatsapp_status" "whatsapp_connection_status" NOT NULL DEFAULT 'NOT_STARTED';

-- CreateIndex
CREATE UNIQUE INDEX "businesses_whatsapp_phone_number_key" ON "businesses"("whatsapp_phone_number");

-- Businesses already mapped to a phone number id (seeded or set by hand) are live.
UPDATE "businesses"
SET "whatsapp_status" = 'CONNECTED',
    "whatsapp_connected_at" = CURRENT_TIMESTAMP
WHERE "whatsapp_phone_number_id" IS NOT NULL;
