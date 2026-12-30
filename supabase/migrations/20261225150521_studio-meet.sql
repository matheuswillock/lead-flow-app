-- Migration: Studio Meet (LiveKit MVP - Fases 1 e 2)
-- Creates studio_meet_rooms, studio_meet_moderation_logs,
-- backoffice_studio_meet_configs and studio_meet_quality_samples.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'StudioMeetRoomStatus'
      AND n.nspname = 'public'
  ) THEN
    CREATE TYPE "public"."StudioMeetRoomStatus" AS ENUM (
      'scheduled',
      'live',
      'ended',
      'cancelled'
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'StudioMeetModerationAction'
      AND n.nspname = 'public'
  ) THEN
    CREATE TYPE "public"."StudioMeetModerationAction" AS ENUM (
      'mute_audio',
      'mute_video',
      'kick'
    );
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS "public"."studio_meet_rooms" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "teamId" UUID NOT NULL,
  "leadId" UUID,
  "organizerProfileId" UUID NOT NULL,
  "code" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "status" "public"."StudioMeetRoomStatus" NOT NULL DEFAULT 'scheduled',
  "startsAt" TIMESTAMPTZ(6) NOT NULL,
  "endsAt" TIMESTAMPTZ(6) NOT NULL,
  "durationMinutes" INTEGER NOT NULL,
  "extendedMinutes" INTEGER NOT NULL DEFAULT 0,
  "maxParticipants" INTEGER NOT NULL DEFAULT 15,
  "endedAt" TIMESTAMPTZ(6),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "studio_meet_rooms_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "studio_meet_rooms_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "public"."corretor_studio_teams"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "studio_meet_rooms_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "public"."corretor_studio_leads"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "studio_meet_rooms_organizerProfileId_fkey" FOREIGN KEY ("organizerProfileId") REFERENCES "public"."corretor_studio_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "studio_meet_rooms_code_key" ON "public"."studio_meet_rooms"("code");
CREATE INDEX IF NOT EXISTS "studio_meet_rooms_teamId_startsAt_idx" ON "public"."studio_meet_rooms"("teamId", "startsAt" DESC);
CREATE INDEX IF NOT EXISTS "studio_meet_rooms_status_endsAt_idx" ON "public"."studio_meet_rooms"("status", "endsAt");
CREATE INDEX IF NOT EXISTS "studio_meet_rooms_leadId_idx" ON "public"."studio_meet_rooms"("leadId");

CREATE TABLE IF NOT EXISTS "public"."studio_meet_moderation_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "roomId" UUID NOT NULL,
  "actorProfileId" UUID NOT NULL,
  "targetIdentity" TEXT NOT NULL,
  "action" "public"."StudioMeetModerationAction" NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "studio_meet_moderation_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "studio_meet_moderation_logs_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "public"."studio_meet_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "studio_meet_moderation_logs_actorProfileId_fkey" FOREIGN KEY ("actorProfileId") REFERENCES "public"."corretor_studio_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "studio_meet_moderation_logs_roomId_createdAt_idx" ON "public"."studio_meet_moderation_logs"("roomId", "createdAt" DESC);

CREATE TABLE IF NOT EXISTS "public"."backoffice_studio_meet_configs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "key" TEXT NOT NULL DEFAULT 'default',
  "livekitUrl" TEXT,
  "apiKey" TEXT,
  "apiSecret" TEXT,
  "updatedByProfileId" UUID,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "backoffice_studio_meet_configs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "backoffice_studio_meet_configs_key_key" ON "public"."backoffice_studio_meet_configs"("key");

CREATE TABLE IF NOT EXISTS "public"."studio_meet_quality_samples" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "roomId" UUID NOT NULL,
  "participantIdentity" TEXT NOT NULL,
  "resolutionHeight" INTEGER,
  "fps" DOUBLE PRECISION,
  "bitrateKbps" INTEGER,
  "packetLossPercent" DOUBLE PRECISION,
  "rttMs" INTEGER,
  "qualityLimitationReason" TEXT,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "studio_meet_quality_samples_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "studio_meet_quality_samples_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "public"."studio_meet_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "studio_meet_quality_samples_roomId_createdAt_idx" ON "public"."studio_meet_quality_samples"("roomId", "createdAt" DESC);
CREATE INDEX IF NOT EXISTS "studio_meet_quality_samples_createdAt_idx" ON "public"."studio_meet_quality_samples"("createdAt" DESC);
