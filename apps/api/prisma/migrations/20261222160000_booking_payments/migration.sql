-- Services are paid in full before a booking is confirmed: bookings can be
-- held while awaiting payment, and a payment belongs to an order or a booking.

-- AlterEnum
ALTER TYPE "booking_status" ADD VALUE 'PENDING_PAYMENT';

-- AlterTable
ALTER TABLE "businesses" ADD COLUMN     "booking_requires_payment" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "paid_at" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "booking_id" UUID,
ALTER COLUMN "order_id" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "payments_booking_id_key" ON "payments"("booking_id");

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- A payment is for exactly one order or one booking.
ALTER TABLE "payments" ADD CONSTRAINT "payments_order_or_booking_check" CHECK (("order_id" IS NULL) <> ("booking_id" IS NULL));
