ALTER TABLE "backoffice_whatsapp_studio_configs"
  ADD COLUMN "audioRecordingEnabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "audioRecordingTeamIds" UUID[] DEFAULT ARRAY[]::UUID[];
