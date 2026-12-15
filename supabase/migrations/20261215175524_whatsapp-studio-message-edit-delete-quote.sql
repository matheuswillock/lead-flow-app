-- WhatsApp Studio: editar, apagar, responder e responsável.
-- Aditiva e idempotente. Não remove nem altera tabelas legadas de WhatsApp.
-- Escrita à mão (não gerada pelo Prisma) porque o `db push` do schema atual
-- tentaria dropar tabelas legadas sem modelo no schema.

ALTER TABLE "whatsapp_studio_messages"
  ADD COLUMN IF NOT EXISTS "deletedByProfileId" UUID,
  ADD COLUMN IF NOT EXISTS "editedAt" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "deletedAt" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "deliveredAt" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "readAt" TIMESTAMPTZ(6),
  ADD COLUMN IF NOT EXISTS "quotedMessageId" UUID,
  ADD COLUMN IF NOT EXISTS "quotedExternalMessageId" TEXT;

ALTER TABLE "whatsapp_studio_conversations"
  ADD COLUMN IF NOT EXISTS "responsibleProfileId" UUID;

DO $$ BEGIN
  ALTER TABLE "whatsapp_studio_messages"
    ADD CONSTRAINT "whatsapp_studio_messages_deletedByProfileId_fkey"
    FOREIGN KEY ("deletedByProfileId") REFERENCES "corretor_studio_profiles"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "whatsapp_studio_messages"
    ADD CONSTRAINT "whatsapp_studio_messages_quotedMessageId_fkey"
    FOREIGN KEY ("quotedMessageId") REFERENCES "whatsapp_studio_messages"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "whatsapp_studio_conversations"
    ADD CONSTRAINT "whatsapp_studio_conversations_responsibleProfileId_fkey"
    FOREIGN KEY ("responsibleProfileId") REFERENCES "corretor_studio_profiles"("id")
    ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "whatsapp_studio_conversations_teamId_responsibleProfileId_idx"
  ON "whatsapp_studio_conversations"("teamId", "responsibleProfileId");
