-- Modem Pay's lookup key for a sent charge, to ask it for the result directly.
ALTER TABLE "payments" ADD COLUMN "intent_secret" VARCHAR(255);
