-- Shop profile the owner fills in and the AI assistant reads.
-- CreateEnum
CREATE TYPE "accepted_payment" AS ENUM ('PAYMENT_LINK', 'CASH_ON_DELIVERY', 'MOBILE_MONEY', 'BANK_TRANSFER');

-- CreateEnum
CREATE TYPE "shop_language" AS ENUM ('ENGLISH', 'WOLOF', 'MANDINKA', 'FULA', 'JOLA', 'SERAHULE', 'FRENCH', 'ARABIC');

-- AlterTable
ALTER TABLE "businesses" ADD COLUMN     "accepted_payments" "accepted_payment"[] DEFAULT ARRAY[]::"accepted_payment"[],
ADD COLUMN     "address" VARCHAR(255),
ADD COLUMN     "delivery_info" VARCHAR(1000),
ADD COLUMN     "description" VARCHAR(500),
ADD COLUMN     "faqs" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "landmark" VARCHAR(255),
ADD COLUMN     "languages" "shop_language"[] DEFAULT ARRAY[]::"shop_language"[],
ADD COLUMN     "policies" VARCHAR(1000);
