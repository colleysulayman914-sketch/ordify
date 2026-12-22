-- Who ended a booking; customer cancellations and unpaid holds count towards
-- the limit on new bookings.
CREATE TYPE "booking_cancel_reason" AS ENUM ('CUSTOMER', 'SHOP', 'UNPAID');

ALTER TABLE "bookings" ADD COLUMN "cancel_reason" "booking_cancel_reason",
ADD COLUMN "cancelled_at" TIMESTAMPTZ(6);

CREATE INDEX "bookings_customer_cancelled_idx" ON "bookings"("business_id", "customer_id", "cancelled_at");
