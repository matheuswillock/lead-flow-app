-- Segredo HMAC dos webhooks da D-API configurável pelo Backoffice (antes só via env).
-- "webhookSecretPrevious" guarda o segredo anterior durante a rotação.

ALTER TABLE "backoffice_whatsapp_studio_configs"
  ADD COLUMN IF NOT EXISTS "webhookSecret" TEXT,
  ADD COLUMN IF NOT EXISTS "webhookSecretPrevious" TEXT;
