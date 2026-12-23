-- A shop can sell products, offer bookable services, or both. Until now the
-- category decided one or the other.
ALTER TABLE "businesses" ADD COLUMN "sells_products" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "offers_services" BOOLEAN NOT NULL DEFAULT false;

-- Existing shops keep what their category gave them, plus anything they have
-- already added (e.g. a salon that also listed products).
UPDATE "businesses" b SET
  "offers_services" =
    b."category"::text IN ('BARBER_SALON', 'SPA_WELLNESS', 'TAILORING', 'REPAIRS', 'EVENTS_PHOTOGRAPHY')
    OR EXISTS (SELECT 1 FROM "services" s WHERE s."business_id" = b."id"),
  "sells_products" =
    b."category"::text NOT IN ('BARBER_SALON', 'SPA_WELLNESS', 'TAILORING', 'REPAIRS', 'EVENTS_PHOTOGRAPHY')
    OR EXISTS (SELECT 1 FROM "products" p WHERE p."business_id" = b."id");
