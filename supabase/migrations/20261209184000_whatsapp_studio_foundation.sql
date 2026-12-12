-- WhatsApp Studio (D-API) foundation migration
-- Adds Manager delegation flag on TeamMember and creates lean WhatsApp Studio tables.

ALTER TABLE "corretor_studio_team_members"
  ADD COLUMN IF NOT EXISTS "canManageTeamWhatsApp" BOOLEAN NOT NULL DEFAULT false;

DO $$ BEGIN
  CREATE TYPE "whatsapp_studio_connection_status" AS ENUM (
    'disconnected',
    'connecting',
    'connected',
    'logged_out',
    'qrcode_timeout'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "whatsapp_studio_message_direction" AS ENUM (
    'inbound',
    'outbound'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "whatsapp_studio_message_type" AS ENUM (
    'text',
    'image',
    'audio',
    'video',
    'document'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "whatsapp_studio_message_status" AS ENUM (
    'pending',
    'sent',
    'delivered',
    'read',
    'failed'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "team_whatsapp_connections" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "teamId" UUID NOT NULL,
  "sessionId" TEXT NOT NULL,
  "webhookToken" TEXT NOT NULL,
  "status" "whatsapp_studio_connection_status" NOT NULL DEFAULT 'disconnected',
  "isEnabled" BOOLEAN NOT NULL DEFAULT true,
  "phoneNumber" TEXT,
  "displayName" TEXT,
  "qrCode" TEXT,
  "qrCodeImage" TEXT,
  "connectedAt" TIMESTAMPTZ(6),
  "disconnectedReason" TEXT,
  "createdByProfileId" UUID NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "team_whatsapp_connections_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "team_whatsapp_connections_teamId_fkey"
    FOREIGN KEY ("teamId") REFERENCES "corretor_studio_teams"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "team_whatsapp_connections_teamId_key"
  ON "team_whatsapp_connections"("teamId");
CREATE UNIQUE INDEX IF NOT EXISTS "team_whatsapp_connections_sessionId_key"
  ON "team_whatsapp_connections"("sessionId");
CREATE UNIQUE INDEX IF NOT EXISTS "team_whatsapp_connections_webhookToken_key"
  ON "team_whatsapp_connections"("webhookToken");

CREATE TABLE IF NOT EXISTS "whatsapp_studio_conversations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "teamId" UUID NOT NULL,
  "connectionId" UUID NOT NULL,
  "leadId" UUID,
  "sdrProfileId" UUID,
  "closerProfileId" UUID,
  "contactPhone" TEXT NOT NULL,
  "contactJid" TEXT,
  "contactName" TEXT,
  "contactAvatarUrl" TEXT,
  "lastMessagePreview" TEXT,
  "lastMessageAt" TIMESTAMPTZ(6),
  "unreadCount" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "whatsapp_studio_conversations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "whatsapp_studio_conversations_teamId_fkey"
    FOREIGN KEY ("teamId") REFERENCES "corretor_studio_teams"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "whatsapp_studio_conversations_connectionId_fkey"
    FOREIGN KEY ("connectionId") REFERENCES "team_whatsapp_connections"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "whatsapp_studio_conversations_leadId_fkey"
    FOREIGN KEY ("leadId") REFERENCES "corretor_studio_leads"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "whatsapp_studio_conversations_sdrProfileId_fkey"
    FOREIGN KEY ("sdrProfileId") REFERENCES "corretor_studio_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "whatsapp_studio_conversations_closerProfileId_fkey"
    FOREIGN KEY ("closerProfileId") REFERENCES "corretor_studio_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "whatsapp_studio_conversations_teamId_contactPhone_key"
  ON "whatsapp_studio_conversations"("teamId", "contactPhone");
CREATE INDEX IF NOT EXISTS "whatsapp_studio_conversations_teamId_leadId_idx"
  ON "whatsapp_studio_conversations"("teamId", "leadId");
CREATE INDEX IF NOT EXISTS "whatsapp_studio_conversations_teamId_sdrProfileId_idx"
  ON "whatsapp_studio_conversations"("teamId", "sdrProfileId");
CREATE INDEX IF NOT EXISTS "whatsapp_studio_conversations_teamId_closerProfileId_idx"
  ON "whatsapp_studio_conversations"("teamId", "closerProfileId");
CREATE INDEX IF NOT EXISTS "whatsapp_studio_conversations_teamId_lastMessageAt_idx"
  ON "whatsapp_studio_conversations"("teamId", "lastMessageAt" DESC);

CREATE TABLE IF NOT EXISTS "whatsapp_studio_messages" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "conversationId" UUID NOT NULL,
  "teamId" UUID NOT NULL,
  "externalMessageId" TEXT,
  "direction" "whatsapp_studio_message_direction" NOT NULL,
  "type" "whatsapp_studio_message_type" NOT NULL DEFAULT 'text',
  "content" TEXT,
  "mediaUrl" TEXT,
  "mediaMimeType" TEXT,
  "mediaFileName" TEXT,
  "status" "whatsapp_studio_message_status" NOT NULL DEFAULT 'sent',
  "sentByProfileId" UUID,
  "timestamp" TIMESTAMPTZ(6) NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "whatsapp_studio_messages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "whatsapp_studio_messages_conversationId_fkey"
    FOREIGN KEY ("conversationId") REFERENCES "whatsapp_studio_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "whatsapp_studio_messages_teamId_fkey"
    FOREIGN KEY ("teamId") REFERENCES "corretor_studio_teams"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "whatsapp_studio_messages_sentByProfileId_fkey"
    FOREIGN KEY ("sentByProfileId") REFERENCES "corretor_studio_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "whatsapp_studio_messages_teamId_externalMessageId_key"
  ON "whatsapp_studio_messages"("teamId", "externalMessageId");
CREATE INDEX IF NOT EXISTS "whatsapp_studio_messages_conversationId_timestamp_idx"
  ON "whatsapp_studio_messages"("conversationId", "timestamp" ASC);
