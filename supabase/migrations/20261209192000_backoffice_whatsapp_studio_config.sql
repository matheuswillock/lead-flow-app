-- Backoffice configuration for WhatsApp Studio (D-API) credentials
-- Allows storing D-API API token and base URL via Backoffice UI without requiring env vars.

CREATE TABLE IF NOT EXISTS "backoffice_whatsapp_studio_configs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "key" TEXT NOT NULL DEFAULT 'default',
  "apiKey" TEXT,
  "baseUrl" TEXT NOT NULL DEFAULT 'https://api.d-api.cloud',
  "updatedByProfileId" UUID,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "backoffice_whatsapp_studio_configs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "backoffice_whatsapp_studio_configs_key_key"
  ON "backoffice_whatsapp_studio_configs"("key");
