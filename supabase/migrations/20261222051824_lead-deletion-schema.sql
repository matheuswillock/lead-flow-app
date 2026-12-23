-- Exclusão de leads: colunas, enum, tabelas de trava/rajada/alerta e valor de notificação.
-- Gerado a partir do delta de prisma/schema.prisma (HEAD -> worktree). Não inclui o drift
-- pré-existente do módulo WhatsApp, que não está modelado no schema.

-- CreateEnum
CREATE TYPE "LeadDeletionAlertStatus" AS ENUM ('pending', 'sending', 'sent', 'failed');

-- AlterEnum
ALTER TYPE "notification_type" ADD VALUE 'LEAD_DELETION_BURST';

-- AlterTable
ALTER TABLE "backoffice_leads" ADD COLUMN     "deletedAt" TIMESTAMPTZ(6),
ADD COLUMN     "deletedByProfileId" UUID,
ADD COLUMN     "purgeAfter" TIMESTAMPTZ(6);

-- AlterTable
ALTER TABLE "corretor_studio_leads" ADD COLUMN     "purgeAfter" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE "corretor_studio_lead_deletion_guards" (
    "teamId" UUID NOT NULL,
    "pausedUntil" TIMESTAMPTZ(6),
    "consecutiveSeries" INTEGER NOT NULL DEFAULT 0,
    "recentDeletions" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "corretor_studio_lead_deletion_guards_pkey" PRIMARY KEY ("teamId")
);

-- CreateTable
CREATE TABLE "corretor_studio_lead_deletion_bursts" (
    "id" UUID NOT NULL,
    "teamId" UUID NOT NULL,
    "seriesNumber" INTEGER NOT NULL,
    "openedAt" TIMESTAMPTZ(6) NOT NULL,
    "pausedUntil" TIMESTAMPTZ(6) NOT NULL,
    "leadIds" UUID[],
    "actorProfileIds" UUID[],
    "snapshot" JSONB,
    "alertTriggered" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "corretor_studio_lead_deletion_bursts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "corretor_studio_lead_deletion_alert_deliveries" (
    "id" UUID NOT NULL,
    "burstId" UUID NOT NULL,
    "teamId" UUID NOT NULL,
    "recipientProfileId" UUID,
    "recipientEmail" TEXT NOT NULL,
    "status" "LeadDeletionAlertStatus" NOT NULL DEFAULT 'pending',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "providerMessageId" TEXT,
    "nextAttemptAt" TIMESTAMPTZ(6) NOT NULL,
    "sentAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "corretor_studio_lead_deletion_alert_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "corretor_studio_lead_deletion_bursts_teamId_openedAt_idx" ON "corretor_studio_lead_deletion_bursts"("teamId", "openedAt" DESC);

-- CreateIndex
CREATE INDEX "corretor_studio_lead_deletion_alert_deliveries_status_nextA_idx" ON "corretor_studio_lead_deletion_alert_deliveries"("status", "nextAttemptAt");

-- CreateIndex
CREATE UNIQUE INDEX "corretor_studio_lead_deletion_alert_deliveries_burstId_reci_key" ON "corretor_studio_lead_deletion_alert_deliveries"("burstId", "recipientEmail");

-- AddForeignKey
ALTER TABLE "backoffice_leads" ADD CONSTRAINT "backoffice_leads_deletedByProfileId_fkey" FOREIGN KEY ("deletedByProfileId") REFERENCES "corretor_studio_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corretor_studio_lead_deletion_guards" ADD CONSTRAINT "corretor_studio_lead_deletion_guards_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "corretor_studio_teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corretor_studio_lead_deletion_bursts" ADD CONSTRAINT "corretor_studio_lead_deletion_bursts_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "corretor_studio_teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corretor_studio_lead_deletion_alert_deliveries" ADD CONSTRAINT "corretor_studio_lead_deletion_alert_deliveries_burstId_fkey" FOREIGN KEY ("burstId") REFERENCES "corretor_studio_lead_deletion_bursts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corretor_studio_lead_deletion_alert_deliveries" ADD CONSTRAINT "corretor_studio_lead_deletion_alert_deliveries_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "corretor_studio_teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "corretor_studio_lead_deletion_alert_deliveries" ADD CONSTRAINT "corretor_studio_lead_deletion_alert_deliveries_recipientPr_fkey" FOREIGN KEY ("recipientProfileId") REFERENCES "corretor_studio_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
