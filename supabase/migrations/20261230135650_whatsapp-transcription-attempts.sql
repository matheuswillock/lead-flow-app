ALTER TABLE "public"."whatsapp_studio_messages"
  ADD COLUMN IF NOT EXISTS "transcriptionAttempts" INTEGER NOT NULL DEFAULT 0;
