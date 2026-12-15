-- Adiciona snapshot de conteúdo enviado e novas categorias de disparo transacional em backoffice_email_dispatches,
-- além de índice por recipientEmail em backoffice_email_logs para unificação de logs por usuário.

ALTER TYPE "public"."backoffice_email_dispatch_category" ADD VALUE IF NOT EXISTS 'subscription_notification';
ALTER TYPE "public"."backoffice_email_dispatch_category" ADD VALUE IF NOT EXISTS 'delinquency_reminder';
ALTER TYPE "public"."backoffice_email_dispatch_category" ADD VALUE IF NOT EXISTS 'adhesion_notification';
ALTER TYPE "public"."backoffice_email_dispatch_category" ADD VALUE IF NOT EXISTS 'account_deletion';
ALTER TYPE "public"."backoffice_email_dispatch_category" ADD VALUE IF NOT EXISTS 'lead_notification';

ALTER TABLE "public"."backoffice_email_dispatches"
  ADD COLUMN IF NOT EXISTS "htmlContent" TEXT,
  ADD COLUMN IF NOT EXISTS "textContent" TEXT,
  ADD COLUMN IF NOT EXISTS "templateName" TEXT;

CREATE INDEX IF NOT EXISTS "backoffice_email_logs_recipient_email_idx"
  ON "public"."backoffice_email_logs" ("recipientEmail");
