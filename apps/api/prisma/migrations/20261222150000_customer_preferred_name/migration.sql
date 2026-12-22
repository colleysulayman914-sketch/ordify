-- The name a customer asked a shop to call them, remembered across chats.
-- AlterTable
ALTER TABLE "conversations" ADD COLUMN     "customer_preferred_name" VARCHAR(80);
