-- Modem Pay's own checkout page for a sent charge (Wave, APS, ... take over there).
ALTER TABLE "payments" ADD COLUMN "checkout_url" VARCHAR(2048);
