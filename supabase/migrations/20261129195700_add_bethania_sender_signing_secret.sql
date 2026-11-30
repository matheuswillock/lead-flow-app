ALTER TABLE "public"."bethania_sender_configs"
  ADD COLUMN IF NOT EXISTS "signingSecret" TEXT;
