-- Studio Meet Fase 3: Gravação em chunks (vídeo + áudio), retenção e transcrição automática

DO $$ BEGIN
  CREATE TYPE "StudioMeetRecordingStatus" AS ENUM ('recording', 'uploaded', 'expired', 'failed');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
  CREATE TYPE "StudioMeetTranscriptionStatus" AS ENUM ('pending', 'processing', 'completed', 'failed');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

ALTER TABLE "backoffice_studio_meet_configs"
  ADD COLUMN IF NOT EXISTS "recordingChunkDurationMinutes" INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS "recordingRetentionDays" INTEGER NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS "recordingQualityPreset" TEXT NOT NULL DEFAULT '720p';

ALTER TABLE "studio_meet_rooms"
  ADD COLUMN IF NOT EXISTS "recordingSessionId" TEXT,
  ADD COLUMN IF NOT EXISTS "totalRecordingChunks" INTEGER,
  ADD COLUMN IF NOT EXISTS "recordingStatus" "StudioMeetRecordingStatus",
  ADD COLUMN IF NOT EXISTS "recordingExpiresAt" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "transcription" TEXT,
  ADD COLUMN IF NOT EXISTS "transcriptionStatus" "StudioMeetTranscriptionStatus",
  ADD COLUMN IF NOT EXISTS "transcriptionError" TEXT,
  ADD COLUMN IF NOT EXISTS "transcribedAt" TIMESTAMPTZ(6);

CREATE INDEX IF NOT EXISTS "studio_meet_rooms_recordingStatus_recordingExpiresAt_idx"
  ON "studio_meet_rooms" ("recordingStatus", "recordingExpiresAt");

CREATE TABLE IF NOT EXISTS "studio_meet_recording_chunks" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "roomId" UUID NOT NULL,
  "recordingSessionId" TEXT NOT NULL,
  "position" INTEGER NOT NULL,
  "videoStoragePath" TEXT,
  "videoSizeBytes" INTEGER,
  "audioStoragePath" TEXT NOT NULL,
  "audioSizeBytes" INTEGER NOT NULL,
  "mimeType" TEXT NOT NULL,
  "durationSeconds" INTEGER,
  "transcription" TEXT,
  "transcriptionStatus" "StudioMeetTranscriptionStatus" NOT NULL DEFAULT 'pending',
  "transcriptionError" TEXT,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "studio_meet_recording_chunks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "studio_meet_recording_chunks_roomId_fkey"
    FOREIGN KEY ("roomId") REFERENCES "studio_meet_rooms"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "studio_meet_recording_chunks_roomId_recordingSessionId_position_key"
  ON "studio_meet_recording_chunks" ("roomId", "recordingSessionId", "position");

CREATE INDEX IF NOT EXISTS "studio_meet_recording_chunks_roomId_recordingSessionId_transcriptionStatus_idx"
  ON "studio_meet_recording_chunks" ("roomId", "recordingSessionId", "transcriptionStatus");
