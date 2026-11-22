-- Remember which inbound message made the last offer (retry-safe bargaining).
ALTER TABLE "price_negotiations" ADD COLUMN     "last_message_id" UUID;
