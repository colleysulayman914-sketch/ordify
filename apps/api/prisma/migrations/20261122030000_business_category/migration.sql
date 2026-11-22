-- CreateEnum
CREATE TYPE "business_category" AS ENUM ('GROCERIES', 'RESTAURANT', 'FASHION', 'BEAUTY', 'ELECTRONICS', 'HOME', 'PHARMACY', 'BARBER_SALON', 'SPA_WELLNESS', 'TAILORING', 'REPAIRS', 'EVENTS_PHOTOGRAPHY', 'OTHER');

-- AlterTable: existing shops start as OTHER until the owner picks a category.
ALTER TABLE "businesses" ADD COLUMN     "category" "business_category" NOT NULL DEFAULT 'OTHER';
