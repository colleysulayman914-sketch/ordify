-- Home visits: shop settings and areas, per-service flag, booking address and fee.
-- AlterTable
ALTER TABLE "bookings" ADD COLUMN     "at_home" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "home_address" VARCHAR(500),
ADD COLUMN     "home_area" VARCHAR(100),
ADD COLUMN     "home_fee_cents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "home_latitude" DOUBLE PRECISION,
ADD COLUMN     "home_longitude" DOUBLE PRECISION,
ADD COLUMN     "home_map_url" VARCHAR(500),
ADD COLUMN     "travel_minutes" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "businesses" ADD COLUMN     "home_service_areas" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN     "home_service_enabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "home_service_travel_minutes" INTEGER NOT NULL DEFAULT 30;

-- AlterTable
ALTER TABLE "services" ADD COLUMN     "available_at_home" BOOLEAN NOT NULL DEFAULT true;
