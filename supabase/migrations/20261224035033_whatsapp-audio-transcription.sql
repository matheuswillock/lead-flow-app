-- Migration: WhatsApp Studio Audio Transcription (POC)
-- Adds transcription state/cache columns to whatsapp_studio_messages
-- and Beta team/user allowlist controls to backoffice_whatsapp_studio_configs.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'WhatsAppStudioTranscriptionStatus'
      AND n.nspname = 'public'
  ) THEN
    CREATE TYPE "public"."WhatsAppStudioTranscriptionStatus" AS ENUM (
      'pending',
      'processing',
      'completed',
      'failed'
    );
  END IF;
END
$$;

ALTER TABLE "public"."whatsapp_studio_messages"
  ADD COLUMN IF NOT EXISTS "transcription" TEXT,
  ADD COLUMN IF NOT EXISTS "transcriptionStatus" "public"."WhatsAppStudioTranscriptionStatus",
  ADD COLUMN IF NOT EXISTS "transcriptionError" TEXT,
  ADD COLUMN IF NOT EXISTS "transcribedAt" TIMESTAMPTZ(6);

ALTER TABLE "public"."backoffice_whatsapp_studio_configs"
  ADD COLUMN IF NOT EXISTS "audioTranscriptionEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "audioTranscriptionTeamIds" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  ADD COLUMN IF NOT EXISTS "audioTranscriptionUserIds" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  ADD COLUMN IF NOT EXISTS "whisperBaseUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "whisperApiKey" TEXT,
  ADD COLUMN IF NOT EXISTS "whisperModel" TEXT,
  ADD COLUMN IF NOT EXISTS "whisperTimeoutMs" INTEGER;
