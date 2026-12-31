-- CreateEnum
CREATE TYPE "dialer_license_seat_status" AS ENUM ('AVAILABLE', 'ASSIGNED', 'SUSPENDED', 'REVOKED');

-- CreateEnum
CREATE TYPE "dialer_call_direction" AS ENUM ('OUTBOUND', 'INBOUND', 'MANUAL');

-- CreateTable
CREATE TABLE "dialer_provider_accounts" (
    "id" UUID NOT NULL,
    "providerKey" TEXT NOT NULL,
    "accountLabel" TEXT NOT NULL,
    "subdomain" TEXT NOT NULL,
    "sipDomain" TEXT NOT NULL,
    "sipWssUrl" TEXT,
    "encryptedMasterToken" TEXT NOT NULL,
    "encryptionKeyId" TEXT NOT NULL DEFAULT 'primary',
    "webhookSecretHash" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "maxSeats" INTEGER NOT NULL DEFAULT 0,
    "maxCampaigns" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "dialer_provider_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dialer_license_seats" (
    "id" UUID NOT NULL,
    "providerAccountId" UUID NOT NULL,
    "externalAgentId" INTEGER NOT NULL,
    "telephonyId" TEXT,
    "extensionNumber" TEXT,
    "encryptedExtensionPassword" TEXT,
    "encryptionKeyId" TEXT NOT NULL DEFAULT 'primary',
    "status" "dialer_license_seat_status" NOT NULL DEFAULT 'AVAILABLE',
    "assignedTeamId" UUID,
    "assignedProfileId" UUID,
    "assignedAt" TIMESTAMPTZ(6),
    "revokedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "dialer_license_seats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dialer_team_configs" (
    "id" UUID NOT NULL,
    "teamId" UUID NOT NULL,
    "providerAccountId" UUID NOT NULL,
    "externalTeamId" INTEGER NOT NULL,
    "encryptedSupervisorToken" TEXT NOT NULL,
    "encryptedAgentServiceToken" TEXT NOT NULL,
    "encryptionKeyId" TEXT NOT NULL DEFAULT 'primary',
    "externalCampaignIds" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "displayName" TEXT,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "dialer_team_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dialer_radar_rule_sets" (
    "id" UUID NOT NULL,
    "teamId" UUID NOT NULL,
    "rulesJson" JSONB NOT NULL,
    "updatedByProfileId" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "dialer_radar_rule_sets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dialer_call_monitorings" (
    "id" UUID NOT NULL,
    "teamId" UUID NOT NULL,
    "callLogId" UUID,
    "externalCallSid" TEXT NOT NULL,
    "evaluatedProfileId" UUID,
    "evaluatorProfileId" UUID NOT NULL,
    "criteriaScoresJson" JSONB NOT NULL,
    "overallScore" DECIMAL(5,2) NOT NULL,
    "strengthNote" TEXT,
    "improvementNote" TEXT,
    "agreedAction" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "dialer_call_monitorings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dialer_audit_logs" (
    "id" UUID NOT NULL,
    "providerAccountId" UUID,
    "teamId" UUID,
    "actorProfileId" UUID,
    "targetProfileId" UUID,
    "seatId" UUID,
    "action" TEXT NOT NULL,
    "metadata" JSONB,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dialer_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dialer_call_logs" (
    "id" UUID NOT NULL,
    "teamId" UUID NOT NULL,
    "leadId" UUID,
    "profileId" UUID,
    "externalCallId" TEXT,
    "externalCallSid" TEXT NOT NULL,
    "externalCampaignId" INTEGER,
    "externalAgentId" INTEGER,
    "phone" TEXT NOT NULL,
    "direction" "dialer_call_direction" NOT NULL DEFAULT 'OUTBOUND',
    "status" TEXT NOT NULL,
    "qualificationId" INTEGER,
    "qualificationName" TEXT,
    "isDmc" BOOLEAN NOT NULL DEFAULT false,
    "isConversion" BOOLEAN NOT NULL DEFAULT false,
    "speakingSeconds" INTEGER NOT NULL DEFAULT 0,
    "startedAt" TIMESTAMPTZ(6) NOT NULL,
    "endedAt" TIMESTAMPTZ(6),
    "leadActivityId" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "dialer_call_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dialer_daily_agent_snapshots" (
    "id" UUID NOT NULL,
    "teamId" UUID NOT NULL,
    "profileId" UUID,
    "externalAgentId" INTEGER NOT NULL,
    "snapshotDate" DATE NOT NULL,
    "loggedSeconds" INTEGER NOT NULL DEFAULT 0,
    "speakingSeconds" INTEGER NOT NULL DEFAULT 0,
    "idleSeconds" INTEGER NOT NULL DEFAULT 0,
    "acwSeconds" INTEGER NOT NULL DEFAULT 0,
    "breakSeconds" INTEGER NOT NULL DEFAULT 0,
    "totalCalls" INTEGER NOT NULL DEFAULT 0,
    "connectedCalls" INTEGER NOT NULL DEFAULT 0,
    "dmcCount" INTEGER NOT NULL DEFAULT 0,
    "conversionCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "dialer_daily_agent_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dialer_rate_limit_windows" (
    "key" TEXT NOT NULL,
    "windowStart" TIMESTAMPTZ(6) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "dialer_rate_limit_windows_pkey" PRIMARY KEY ("key","windowStart")
);

-- CreateIndex
CREATE INDEX "dialer_provider_accounts_isActive_idx" ON "dialer_provider_accounts"("isActive");

-- CreateIndex
CREATE UNIQUE INDEX "dialer_provider_accounts_providerKey_subdomain_key" ON "dialer_provider_accounts"("providerKey", "subdomain");

-- CreateIndex
CREATE INDEX "dialer_license_seats_assignedTeamId_status_idx" ON "dialer_license_seats"("assignedTeamId", "status");

-- CreateIndex
CREATE INDEX "dialer_license_seats_assignedProfileId_status_idx" ON "dialer_license_seats"("assignedProfileId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "dialer_license_seats_providerAccountId_externalAgentId_key" ON "dialer_license_seats"("providerAccountId", "externalAgentId");

-- CreateIndex
CREATE UNIQUE INDEX "dialer_team_configs_teamId_key" ON "dialer_team_configs"("teamId");

-- CreateIndex
CREATE INDEX "dialer_team_configs_providerAccountId_isEnabled_idx" ON "dialer_team_configs"("providerAccountId", "isEnabled");

-- CreateIndex
CREATE UNIQUE INDEX "dialer_radar_rule_sets_teamId_key" ON "dialer_radar_rule_sets"("teamId");

-- CreateIndex
CREATE INDEX "dialer_call_monitorings_teamId_createdAt_idx" ON "dialer_call_monitorings"("teamId", "createdAt");

-- CreateIndex
CREATE INDEX "dialer_call_monitorings_externalCallSid_idx" ON "dialer_call_monitorings"("externalCallSid");

-- CreateIndex
CREATE INDEX "dialer_audit_logs_teamId_createdAt_idx" ON "dialer_audit_logs"("teamId", "createdAt");

-- CreateIndex
CREATE INDEX "dialer_audit_logs_providerAccountId_createdAt_idx" ON "dialer_audit_logs"("providerAccountId", "createdAt");

-- CreateIndex
CREATE INDEX "dialer_audit_logs_action_createdAt_idx" ON "dialer_audit_logs"("action", "createdAt");

-- CreateIndex
CREATE INDEX "dialer_call_logs_teamId_startedAt_idx" ON "dialer_call_logs"("teamId", "startedAt");

-- CreateIndex
CREATE INDEX "dialer_call_logs_teamId_profileId_startedAt_idx" ON "dialer_call_logs"("teamId", "profileId", "startedAt");

-- CreateIndex
CREATE INDEX "dialer_call_logs_leadId_idx" ON "dialer_call_logs"("leadId");

-- CreateIndex
CREATE UNIQUE INDEX "dialer_call_logs_teamId_externalCallSid_key" ON "dialer_call_logs"("teamId", "externalCallSid");

-- CreateIndex
CREATE INDEX "dialer_daily_agent_snapshots_teamId_snapshotDate_idx" ON "dialer_daily_agent_snapshots"("teamId", "snapshotDate");

-- CreateIndex
CREATE UNIQUE INDEX "dialer_daily_agent_snapshots_teamId_externalAgentId_snapsho_key" ON "dialer_daily_agent_snapshots"("teamId", "externalAgentId", "snapshotDate");

-- CreateIndex
CREATE INDEX "dialer_rate_limit_windows_windowStart_idx" ON "dialer_rate_limit_windows"("windowStart");

-- AddForeignKey
ALTER TABLE "dialer_license_seats" ADD CONSTRAINT "dialer_license_seats_providerAccountId_fkey" FOREIGN KEY ("providerAccountId") REFERENCES "dialer_provider_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dialer_license_seats" ADD CONSTRAINT "dialer_license_seats_assignedTeamId_fkey" FOREIGN KEY ("assignedTeamId") REFERENCES "corretor_studio_teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dialer_license_seats" ADD CONSTRAINT "dialer_license_seats_assignedProfileId_fkey" FOREIGN KEY ("assignedProfileId") REFERENCES "corretor_studio_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dialer_team_configs" ADD CONSTRAINT "dialer_team_configs_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "corretor_studio_teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dialer_team_configs" ADD CONSTRAINT "dialer_team_configs_providerAccountId_fkey" FOREIGN KEY ("providerAccountId") REFERENCES "dialer_provider_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dialer_radar_rule_sets" ADD CONSTRAINT "dialer_radar_rule_sets_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "corretor_studio_teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dialer_radar_rule_sets" ADD CONSTRAINT "dialer_radar_rule_sets_updatedByProfileId_fkey" FOREIGN KEY ("updatedByProfileId") REFERENCES "corretor_studio_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dialer_call_monitorings" ADD CONSTRAINT "dialer_call_monitorings_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "corretor_studio_teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dialer_call_monitorings" ADD CONSTRAINT "dialer_call_monitorings_callLogId_fkey" FOREIGN KEY ("callLogId") REFERENCES "dialer_call_logs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dialer_call_monitorings" ADD CONSTRAINT "dialer_call_monitorings_evaluatedProfileId_fkey" FOREIGN KEY ("evaluatedProfileId") REFERENCES "corretor_studio_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dialer_call_monitorings" ADD CONSTRAINT "dialer_call_monitorings_evaluatorProfileId_fkey" FOREIGN KEY ("evaluatorProfileId") REFERENCES "corretor_studio_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dialer_audit_logs" ADD CONSTRAINT "dialer_audit_logs_providerAccountId_fkey" FOREIGN KEY ("providerAccountId") REFERENCES "dialer_provider_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dialer_audit_logs" ADD CONSTRAINT "dialer_audit_logs_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "corretor_studio_teams"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dialer_audit_logs" ADD CONSTRAINT "dialer_audit_logs_actorProfileId_fkey" FOREIGN KEY ("actorProfileId") REFERENCES "corretor_studio_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dialer_audit_logs" ADD CONSTRAINT "dialer_audit_logs_targetProfileId_fkey" FOREIGN KEY ("targetProfileId") REFERENCES "corretor_studio_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dialer_audit_logs" ADD CONSTRAINT "dialer_audit_logs_seatId_fkey" FOREIGN KEY ("seatId") REFERENCES "dialer_license_seats"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dialer_call_logs" ADD CONSTRAINT "dialer_call_logs_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "corretor_studio_teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dialer_call_logs" ADD CONSTRAINT "dialer_call_logs_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "corretor_studio_leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dialer_call_logs" ADD CONSTRAINT "dialer_call_logs_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "corretor_studio_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dialer_daily_agent_snapshots" ADD CONSTRAINT "dialer_daily_agent_snapshots_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "corretor_studio_teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dialer_daily_agent_snapshots" ADD CONSTRAINT "dialer_daily_agent_snapshots_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "corretor_studio_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Security: server-only dialer tables (RLS + REVOKE anon/authenticated + GRANT service_role)
ALTER TABLE "public"."dialer_provider_accounts" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "public"."dialer_provider_accounts" FROM anon;
REVOKE ALL ON TABLE "public"."dialer_provider_accounts" FROM authenticated;
GRANT ALL ON TABLE "public"."dialer_provider_accounts" TO service_role;
ALTER TABLE "public"."dialer_license_seats" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "public"."dialer_license_seats" FROM anon;
REVOKE ALL ON TABLE "public"."dialer_license_seats" FROM authenticated;
GRANT ALL ON TABLE "public"."dialer_license_seats" TO service_role;
ALTER TABLE "public"."dialer_team_configs" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "public"."dialer_team_configs" FROM anon;
REVOKE ALL ON TABLE "public"."dialer_team_configs" FROM authenticated;
GRANT ALL ON TABLE "public"."dialer_team_configs" TO service_role;
ALTER TABLE "public"."dialer_radar_rule_sets" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "public"."dialer_radar_rule_sets" FROM anon;
REVOKE ALL ON TABLE "public"."dialer_radar_rule_sets" FROM authenticated;
GRANT ALL ON TABLE "public"."dialer_radar_rule_sets" TO service_role;
ALTER TABLE "public"."dialer_call_monitorings" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "public"."dialer_call_monitorings" FROM anon;
REVOKE ALL ON TABLE "public"."dialer_call_monitorings" FROM authenticated;
GRANT ALL ON TABLE "public"."dialer_call_monitorings" TO service_role;
ALTER TABLE "public"."dialer_audit_logs" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "public"."dialer_audit_logs" FROM anon;
REVOKE ALL ON TABLE "public"."dialer_audit_logs" FROM authenticated;
GRANT ALL ON TABLE "public"."dialer_audit_logs" TO service_role;
ALTER TABLE "public"."dialer_call_logs" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "public"."dialer_call_logs" FROM anon;
REVOKE ALL ON TABLE "public"."dialer_call_logs" FROM authenticated;
GRANT ALL ON TABLE "public"."dialer_call_logs" TO service_role;
ALTER TABLE "public"."dialer_daily_agent_snapshots" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "public"."dialer_daily_agent_snapshots" FROM anon;
REVOKE ALL ON TABLE "public"."dialer_daily_agent_snapshots" FROM authenticated;
GRANT ALL ON TABLE "public"."dialer_daily_agent_snapshots" TO service_role;
ALTER TABLE "public"."dialer_rate_limit_windows" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "public"."dialer_rate_limit_windows" FROM anon;
REVOKE ALL ON TABLE "public"."dialer_rate_limit_windows" FROM authenticated;
GRANT ALL ON TABLE "public"."dialer_rate_limit_windows" TO service_role;
