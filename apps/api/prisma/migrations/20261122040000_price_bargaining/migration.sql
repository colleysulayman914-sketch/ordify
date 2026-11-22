-- Bargaining: optional last price per product, and per-customer negotiations.
-- AlterTable
ALTER TABLE "products" ADD COLUMN     "min_price_cents" INTEGER;

-- CreateTable
CREATE TABLE "price_negotiations" (
    "id" UUID NOT NULL,
    "business_id" UUID NOT NULL,
    "customer_id" UUID NOT NULL,
    "product_id" UUID NOT NULL,
    "asking_price_cents" INTEGER NOT NULL,
    "agreed_price_cents" INTEGER,
    "rounds" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "price_negotiations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "price_negotiations_business_customer_product_key" ON "price_negotiations"("business_id", "customer_id", "product_id");

-- AddForeignKey
ALTER TABLE "price_negotiations" ADD CONSTRAINT "price_negotiations_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_negotiations" ADD CONSTRAINT "price_negotiations_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "price_negotiations" ADD CONSTRAINT "price_negotiations_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

