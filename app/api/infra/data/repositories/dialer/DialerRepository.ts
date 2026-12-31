import type { Prisma } from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"
import type { DialerLicenseSeatStatus } from "@/lib/dialer-provider/types"
import type {
  DialerAuditLogData,
  DialerBridgeTargetRow,
  DialerCallLogRecord,
  DialerLicenseSeatRecord,
  DialerProviderAccountRecord,
  DialerSeatCounts,
  DialerTeamConfigRecord,
  IDialerRepository,
  UpsertDialerCallLogData,
  UpsertDialerProviderAccountData,
  UpsertDialerTeamConfigData,
  UpsertExternalSeatData,
} from "./IDialerRepository"

const PROVIDER_ACCOUNT_SELECT = {
  id: true,
  providerKey: true,
  accountLabel: true,
  subdomain: true,
  sipDomain: true,
  sipWssUrl: true,
  encryptedMasterToken: true,
  encryptionKeyId: true,
  webhookSecretHash: true,
  isActive: true,
  maxSeats: true,
  maxCampaigns: true,
  createdAt: true,
  updatedAt: true,
} as const

const LICENSE_SEAT_SELECT = {
  id: true,
  providerAccountId: true,
  externalAgentId: true,
  telephonyId: true,
  extensionNumber: true,
  encryptedExtensionPassword: true,
  encryptionKeyId: true,
  status: true,
  assignedTeamId: true,
  assignedProfileId: true,
  assignedAt: true,
  revokedAt: true,
  createdAt: true,
  updatedAt: true,
} as const

const TEAM_CONFIG_SELECT = {
  id: true,
  teamId: true,
  providerAccountId: true,
  externalTeamId: true,
  encryptedSupervisorToken: true,
  encryptedAgentServiceToken: true,
  encryptionKeyId: true,
  externalCampaignIds: true,
  displayName: true,
  isEnabled: true,
  createdAt: true,
  updatedAt: true,
} as const

const CALL_LOG_SELECT = {
  id: true,
  teamId: true,
  leadId: true,
  profileId: true,
  externalCallId: true,
  externalCallSid: true,
  externalCampaignId: true,
  externalAgentId: true,
  phone: true,
  direction: true,
  status: true,
  qualificationId: true,
  qualificationName: true,
  isDmc: true,
  isConversion: true,
  speakingSeconds: true,
  startedAt: true,
  endedAt: true,
  leadActivityId: true,
} as const

export class DialerRepository implements IDialerRepository {
  async listProviderAccounts(): Promise<DialerProviderAccountRecord[]> {
    return prisma.dialerProviderAccount.findMany({
      select: PROVIDER_ACCOUNT_SELECT,
      orderBy: { createdAt: "desc" },
    })
  }

  async findProviderAccountById(id: string): Promise<DialerProviderAccountRecord | null> {
    return prisma.dialerProviderAccount.findUnique({
      where: { id },
      select: PROVIDER_ACCOUNT_SELECT,
    })
  }

  async findActiveProviderAccountByWebhookSecretHash(
    secretHash: string,
  ): Promise<DialerProviderAccountRecord | null> {
    return prisma.dialerProviderAccount.findFirst({
      where: { isActive: true, webhookSecretHash: secretHash },
      select: PROVIDER_ACCOUNT_SELECT,
    })
  }

  async listActiveProviderAccounts(): Promise<DialerProviderAccountRecord[]> {
    return prisma.dialerProviderAccount.findMany({
      where: { isActive: true },
      select: PROVIDER_ACCOUNT_SELECT,
    })
  }

  async upsertProviderAccount(
    data: UpsertDialerProviderAccountData,
  ): Promise<DialerProviderAccountRecord> {
    const normalizedProvider = data.providerKey.trim().toLowerCase()
    const normalizedSubdomain = data.subdomain.trim().toLowerCase()

    return prisma.dialerProviderAccount.upsert({
      where: {
        providerKey_subdomain: {
          providerKey: normalizedProvider,
          subdomain: normalizedSubdomain,
        },
      },
      create: {
        providerKey: normalizedProvider,
        accountLabel: data.accountLabel.trim(),
        subdomain: normalizedSubdomain,
        sipDomain: data.sipDomain.trim(),
        sipWssUrl: data.sipWssUrl?.trim() || null,
        encryptedMasterToken: data.encryptedMasterToken,
        encryptionKeyId: data.encryptionKeyId,
        webhookSecretHash: data.webhookSecretHash ?? null,
        isActive: data.isActive ?? true,
        maxSeats: data.maxSeats ?? 0,
        maxCampaigns: data.maxCampaigns ?? 0,
      },
      update: {
        accountLabel: data.accountLabel.trim(),
        sipDomain: data.sipDomain.trim(),
        sipWssUrl: data.sipWssUrl?.trim() || null,
        encryptedMasterToken: data.encryptedMasterToken,
        encryptionKeyId: data.encryptionKeyId,
        ...(data.webhookSecretHash !== undefined
          ? { webhookSecretHash: data.webhookSecretHash }
          : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        ...(data.maxSeats !== undefined ? { maxSeats: data.maxSeats } : {}),
        ...(data.maxCampaigns !== undefined ? { maxCampaigns: data.maxCampaigns } : {}),
      },
      select: PROVIDER_ACCOUNT_SELECT,
    })
  }

  async listSeats(filters?: {
    providerAccountId?: string
    teamId?: string
    status?: DialerLicenseSeatStatus
  }): Promise<DialerLicenseSeatRecord[]> {
    return prisma.dialerLicenseSeat.findMany({
      where: {
        ...(filters?.providerAccountId
          ? { providerAccountId: filters.providerAccountId }
          : {}),
        ...(filters?.teamId ? { assignedTeamId: filters.teamId } : {}),
        ...(filters?.status ? { status: filters.status } : {}),
      },
      select: LICENSE_SEAT_SELECT,
      orderBy: [{ status: "asc" }, { externalAgentId: "asc" }],
    })
  }

  async findSeatById(id: string): Promise<DialerLicenseSeatRecord | null> {
    return prisma.dialerLicenseSeat.findUnique({
      where: { id },
      select: LICENSE_SEAT_SELECT,
    })
  }

  async findAssignedSeatByProfile(
    teamId: string,
    profileId: string,
  ): Promise<DialerLicenseSeatRecord | null> {
    return prisma.dialerLicenseSeat.findFirst({
      where: {
        assignedTeamId: teamId,
        assignedProfileId: profileId,
        status: "ASSIGNED",
      },
      select: LICENSE_SEAT_SELECT,
    })
  }

  async findFirstAvailableSeat(
    providerAccountId: string,
  ): Promise<DialerLicenseSeatRecord | null> {
    return prisma.dialerLicenseSeat.findFirst({
      where: {
        providerAccountId,
        status: "AVAILABLE",
      },
      select: LICENSE_SEAT_SELECT,
      orderBy: { externalAgentId: "asc" },
    })
  }

  async findSeatByExternalAgentId(
    providerAccountId: string,
    externalAgentId: number,
  ): Promise<DialerLicenseSeatRecord | null> {
    return prisma.dialerLicenseSeat.findUnique({
      where: {
        providerAccountId_externalAgentId: {
          providerAccountId,
          externalAgentId,
        },
      },
      select: LICENSE_SEAT_SELECT,
    })
  }

  async upsertExternalSeatFromSync(
    data: UpsertExternalSeatData,
  ): Promise<DialerLicenseSeatRecord> {
    return prisma.dialerLicenseSeat.upsert({
      where: {
        providerAccountId_externalAgentId: {
          providerAccountId: data.providerAccountId,
          externalAgentId: data.externalAgentId,
        },
      },
      create: {
        providerAccountId: data.providerAccountId,
        externalAgentId: data.externalAgentId,
        telephonyId: data.telephonyId,
        extensionNumber: data.extensionNumber,
        encryptedExtensionPassword: data.encryptedExtensionPassword,
        encryptionKeyId: data.encryptionKeyId,
        status: "AVAILABLE",
      },
      update: {
        telephonyId: data.telephonyId,
        extensionNumber: data.extensionNumber,
        ...(data.encryptedExtensionPassword
          ? {
              encryptedExtensionPassword: data.encryptedExtensionPassword,
              encryptionKeyId: data.encryptionKeyId,
            }
          : {}),
      },
      select: LICENSE_SEAT_SELECT,
    })
  }

  async claimAvailableSeatAtomic(input: {
    readonly seatId: string
    readonly teamId: string
    readonly profileId: string
    readonly now: Date
  }): Promise<boolean> {
    const result = await prisma.dialerLicenseSeat.updateMany({
      where: {
        id: input.seatId,
        status: "AVAILABLE",
      },
      data: {
        status: "ASSIGNED",
        assignedTeamId: input.teamId,
        assignedProfileId: input.profileId,
        assignedAt: input.now,
        revokedAt: null,
      },
    })
    return result.count === 1
  }

  async releaseOrRevokeSeat(input: {
    readonly seatId: string
    readonly nextStatus: "AVAILABLE" | "REVOKED"
    readonly now: Date
  }): Promise<DialerLicenseSeatRecord> {
    return prisma.dialerLicenseSeat.update({
      where: { id: input.seatId },
      data: {
        status: input.nextStatus,
        assignedTeamId: null,
        assignedProfileId: null,
        assignedAt: null,
        revokedAt: input.nextStatus === "REVOKED" ? input.now : null,
      },
      select: LICENSE_SEAT_SELECT,
    })
  }

  async countSeatsByStatus(providerAccountId?: string): Promise<DialerSeatCounts> {
    const groups = await prisma.dialerLicenseSeat.groupBy({
      by: ["status"],
      where: providerAccountId ? { providerAccountId } : undefined,
      _count: { _all: true },
    })

    const counts: DialerSeatCounts = {
      AVAILABLE: 0,
      ASSIGNED: 0,
      SUSPENDED: 0,
      REVOKED: 0,
      total: 0,
    }
    const mutable = { ...counts }
    for (const group of groups) {
      const n = group._count._all
      mutable[group.status] = n
      mutable.total += n
    }
    return mutable
  }

  async listTeamConfigs(): Promise<DialerTeamConfigRecord[]> {
    return prisma.dialerTeamConfig.findMany({
      select: TEAM_CONFIG_SELECT,
      orderBy: { createdAt: "desc" },
    })
  }

  async findTeamConfigByTeamId(teamId: string): Promise<DialerTeamConfigRecord | null> {
    return prisma.dialerTeamConfig.findUnique({
      where: { teamId },
      select: TEAM_CONFIG_SELECT,
    })
  }

  async findTeamConfigByExternalCampaignId(
    providerAccountId: string,
    externalCampaignId: number,
  ): Promise<DialerTeamConfigRecord | null> {
    return prisma.dialerTeamConfig.findFirst({
      where: {
        providerAccountId,
        externalCampaignIds: { has: externalCampaignId },
      },
      select: TEAM_CONFIG_SELECT,
    })
  }

  async upsertTeamConfig(data: UpsertDialerTeamConfigData): Promise<DialerTeamConfigRecord> {
    return prisma.dialerTeamConfig.upsert({
      where: { teamId: data.teamId },
      create: {
        teamId: data.teamId,
        providerAccountId: data.providerAccountId,
        externalTeamId: data.externalTeamId,
        encryptedSupervisorToken: data.encryptedSupervisorToken,
        encryptedAgentServiceToken: data.encryptedAgentServiceToken,
        encryptionKeyId: data.encryptionKeyId,
        externalCampaignIds: data.externalCampaignIds,
        displayName: data.displayName ?? null,
        isEnabled: data.isEnabled ?? true,
      },
      update: {
        providerAccountId: data.providerAccountId,
        externalTeamId: data.externalTeamId,
        encryptedSupervisorToken: data.encryptedSupervisorToken,
        encryptedAgentServiceToken: data.encryptedAgentServiceToken,
        encryptionKeyId: data.encryptionKeyId,
        externalCampaignIds: data.externalCampaignIds,
        ...(data.displayName !== undefined ? { displayName: data.displayName } : {}),
        ...(data.isEnabled !== undefined ? { isEnabled: data.isEnabled } : {}),
      },
      select: TEAM_CONFIG_SELECT,
    })
  }

  async setTeamConfigEnabled(
    teamId: string,
    isEnabled: boolean,
  ): Promise<DialerTeamConfigRecord> {
    return prisma.dialerTeamConfig.update({
      where: { teamId },
      data: { isEnabled },
      select: TEAM_CONFIG_SELECT,
    })
  }

  async addCampaignIdToTeamConfig(teamId: string, campaignId: number): Promise<void> {
    const existing = await prisma.dialerTeamConfig.findUnique({
      where: { teamId },
      select: { externalCampaignIds: true },
    })
    if (!existing) return
    const nextIds = Array.from(new Set([...existing.externalCampaignIds, campaignId]))
    await prisma.dialerTeamConfig.update({
      where: { teamId },
      data: { externalCampaignIds: nextIds },
      select: { id: true },
    })
  }

  async listBridgeTargets(): Promise<DialerBridgeTargetRow[]> {
    const configs = await prisma.dialerTeamConfig.findMany({
      where: {
        isEnabled: true,
        providerAccount: { isActive: true },
      },
      select: {
        teamId: true,
        externalTeamId: true,
        externalCampaignIds: true,
        encryptedSupervisorToken: true,
        encryptedAgentServiceToken: true,
        encryptionKeyId: true,
        providerAccount: {
          select: {
            providerKey: true,
            subdomain: true,
          },
        },
        team: {
          select: {
            dialerAssignedSeats: {
              where: { status: "ASSIGNED", assignedProfileId: { not: null } },
              select: {
                id: true,
                assignedProfileId: true,
                externalAgentId: true,
              },
            },
          },
        },
      },
    })

    return configs.map((config) => ({
      teamId: config.teamId,
      providerKey: config.providerAccount.providerKey,
      subdomain: config.providerAccount.subdomain,
      externalTeamId: config.externalTeamId,
      externalCampaignIds: config.externalCampaignIds,
      encryptedSupervisorToken: config.encryptedSupervisorToken,
      encryptedAgentServiceToken: config.encryptedAgentServiceToken,
      encryptionKeyId: config.encryptionKeyId,
      assignedSeats: config.team.dialerAssignedSeats
        .filter((seat): seat is { id: string; assignedProfileId: string; externalAgentId: number } =>
          Boolean(seat.assignedProfileId),
        )
        .map((seat) => ({
          seatId: seat.id,
          profileId: seat.assignedProfileId,
          externalAgentId: seat.externalAgentId,
        })),
    }))
  }

  async teamExists(teamId: string): Promise<boolean> {
    const team = await prisma.team.findFirst({
      where: { id: teamId, deletedAt: null },
      select: { id: true },
    })
    return Boolean(team)
  }

  async isProfileMemberOfTeam(teamId: string, profileId: string): Promise<boolean> {
    const member = await prisma.teamMember.findUnique({
      where: { teamId_profileId: { teamId, profileId } },
      select: { id: true },
    })
    return Boolean(member)
  }

  async upsertCallLogFromWebhook(data: UpsertDialerCallLogData): Promise<DialerCallLogRecord> {
    return prisma.dialerCallLog.upsert({
      where: {
        teamId_externalCallSid: {
          teamId: data.teamId,
          externalCallSid: data.externalCallSid,
        },
      },
      create: {
        teamId: data.teamId,
        leadId: data.leadId,
        profileId: data.profileId,
        externalCallId: data.externalCallId,
        externalCallSid: data.externalCallSid,
        externalCampaignId: data.externalCampaignId,
        externalAgentId: data.externalAgentId,
        phone: data.phone,
        direction: data.direction,
        status: data.status,
        qualificationId: data.qualificationId,
        qualificationName: data.qualificationName,
        isDmc: data.isDmc,
        isConversion: data.isConversion,
        speakingSeconds: data.speakingSeconds,
        startedAt: data.startedAt,
        endedAt: data.endedAt,
      },
      update: {
        ...(data.leadId ? { leadId: data.leadId } : {}),
        ...(data.profileId ? { profileId: data.profileId } : {}),
        ...(data.externalCallId ? { externalCallId: data.externalCallId } : {}),
        ...(data.externalCampaignId !== null
          ? { externalCampaignId: data.externalCampaignId }
          : {}),
        ...(data.externalAgentId !== null ? { externalAgentId: data.externalAgentId } : {}),
        status: data.status,
        qualificationId: data.qualificationId,
        qualificationName: data.qualificationName,
        isDmc: data.isDmc,
        isConversion: data.isConversion,
        speakingSeconds: data.speakingSeconds,
        ...(data.endedAt ? { endedAt: data.endedAt } : {}),
      },
      select: CALL_LOG_SELECT,
    })
  }

  async findCallLogByIdForTeam(
    teamId: string,
    callLogId: string,
  ): Promise<DialerCallLogRecord | null> {
    return prisma.dialerCallLog.findFirst({
      where: { id: callLogId, teamId },
      select: CALL_LOG_SELECT,
    })
  }

  async findLeadByIdInTeam(
    teamId: string,
    leadId: string,
  ): Promise<{ id: string; name: string; phone: string | null; phoneE164: string | null } | null> {
    return prisma.lead.findFirst({
      where: { id: leadId, teamId, deletedAt: null },
      select: { id: true, name: true, phone: true, phoneE164: true },
    })
  }

  private matchesCanonicalPhoneDigits(candidateRaw: string | null | undefined, targetDigits: string): boolean {
    const candidateDigits = (candidateRaw ?? "").replace(/\D/g, "")
    if (!candidateDigits || !targetDigits) return false
    if (candidateDigits === targetDigits) return true
    if (
      (targetDigits.length === 10 || targetDigits.length === 11) &&
      candidateDigits === `55${targetDigits}`
    ) {
      return true
    }
    if (
      targetDigits.startsWith("55") &&
      (targetDigits.length === 12 || targetDigits.length === 13) &&
      candidateDigits === targetDigits.slice(2)
    ) {
      return true
    }
    return (candidateDigits.length === 8 || targetDigits.length === 8) && candidateDigits.slice(-8) === targetDigits.slice(-8)
  }

  async findLeadByNormalizedPhoneInTeam(
    teamId: string,
    digits: string,
  ): Promise<{ id: string } | null> {
    const clean = digits.replace(/\D/g, "")
    if (clean.length < 8) return null
    const tail = clean.slice(-8)

    const candidates = await prisma.lead.findMany({
      where: {
        teamId,
        deletedAt: null,
        OR: [{ phoneE164: { endsWith: tail } }, { phone: { endsWith: tail } }],
      },
      select: { id: true, phone: true, phoneE164: true },
      orderBy: { updatedAt: "desc" },
      take: 20,
    })

    const matched = candidates.find(
      (lead) =>
        this.matchesCanonicalPhoneDigits(lead.phoneE164, clean) ||
        this.matchesCanonicalPhoneDigits(lead.phone, clean),
    )
    return matched ? { id: matched.id } : null
  }

  async findLeadDetailByNormalizedPhoneInTeam(
    teamId: string,
    digits: string,
  ): Promise<{
    id: string
    name: string
    email: string | null
    phone: string | null
    notes: string | null
    status: string | null
  } | null> {
    const clean = digits.replace(/\D/g, "")
    if (clean.length < 8) return null
    const tail = clean.slice(-8)

    const candidates = await prisma.lead.findMany({
      where: {
        teamId,
        deletedAt: null,
        OR: [{ phoneE164: { endsWith: tail } }, { phone: { endsWith: tail } }],
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        phoneE164: true,
        notes: true,
        status: true,
      },
      orderBy: { updatedAt: "desc" },
      take: 20,
    })

    const matched = candidates.find(
      (lead) =>
        this.matchesCanonicalPhoneDigits(lead.phoneE164, clean) ||
        this.matchesCanonicalPhoneDigits(lead.phone, clean),
    )
    if (!matched) return null
    return {
      id: matched.id,
      name: matched.name,
      email: matched.email,
      phone: matched.phone,
      notes: matched.notes,
      status: matched.status,
    }
  }

  async upsertLeadFromDialer(input: {
    readonly teamId: string
    readonly managerId: string
    readonly profileId: string
    readonly leadId?: string | null
    readonly name: string
    readonly phone: string
    readonly email?: string | null
    readonly notes?: string | null
  }): Promise<{
    id: string
    name: string
    email: string | null
    phone: string | null
    notes: string | null
    status: string | null
  }> {
    if (input.leadId) {
      const existing = await prisma.lead.findFirst({
        where: { id: input.leadId, teamId: input.teamId, deletedAt: null },
        select: { id: true },
      })
      if (existing) {
        return prisma.lead.update({
          where: { id: existing.id },
          data: {
            name: input.name.trim(),
            phone: input.phone.trim(),
            email: input.email?.trim() || null,
            notes: input.notes?.trim() || null,
            updatedBy: input.profileId,
          },
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            notes: true,
            status: true,
          },
        })
      }
    }

    const code = `LD-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
    return prisma.lead.create({
      data: {
        leadCode: code,
        managerId: input.managerId,
        teamId: input.teamId,
        assignedTo: input.profileId,
        createdBy: input.profileId,
        updatedBy: input.profileId,
        status: "new_opportunity",
        name: input.name.trim(),
        phone: input.phone.trim(),
        email: input.email?.trim() || null,
        notes: input.notes?.trim() || null,
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        notes: true,
        status: true,
      },
    })
  }

  async markLeadAsScheduledFromDialer(
    teamId: string,
    leadId: string,
    profileId: string | null,
    meetingDate?: Date | null,
  ): Promise<void> {
    await prisma.lead.updateMany({
      where: {
        id: leadId,
        teamId,
        deletedAt: null,
      },
      data: {
        status: "scheduled",
        ...(meetingDate ? { meetingDate } : {}),
        ...(profileId ? { updatedBy: profileId } : {}),
      },
    })
  }

  async createCallLeadActivity(input: {
    readonly leadId: string
    readonly createdBy: string | null
    readonly outcome: string | null
    readonly durationMinutes: number
    readonly body: string
    readonly payload: Record<string, unknown>
  }): Promise<{ id: string }> {
    return prisma.leadActivity.create({
      data: {
        leadId: input.leadId,
        type: "call",
        createdBy: input.createdBy,
        outcome: input.outcome,
        duration: input.durationMinutes,
        body: input.body,
        payload: input.payload as Prisma.InputJsonValue,
      },
      select: { id: true },
    })
  }

  async attachLeadActivityToCallLog(callLogId: string, leadActivityId: string): Promise<void> {
    await prisma.dialerCallLog.update({
      where: { id: callLogId },
      data: { leadActivityId },
      select: { id: true },
    })
  }

  async createAuditLog(data: DialerAuditLogData): Promise<void> {
    await prisma.dialerAuditLog.create({
      data: {
        providerAccountId: data.providerAccountId ?? null,
        teamId: data.teamId ?? null,
        actorProfileId: data.actorProfileId ?? null,
        targetProfileId: data.targetProfileId ?? null,
        seatId: data.seatId ?? null,
        action: data.action,
        metadata: (data.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
      },
      select: { id: true },
    })
  }

  async getTeamCallOverviewStats(
    teamId: string,
    from: Date,
    to: Date,
  ): Promise<{
    readonly totalCalls: number
    readonly connectedCalls: number
    readonly dmcCalls: number
    readonly conversionCalls: number
    readonly totalSpeakingSeconds: number
    readonly byQualification: Array<{ readonly name: string; readonly count: number }>
  }> {
    const where: Prisma.DialerCallLogWhereInput = {
      teamId,
      startedAt: { gte: from, lte: to },
    }

    const [aggregate, connectedCalls, dmcCalls, conversionCalls, qualificationGroups] =
      await Promise.all([
        prisma.dialerCallLog.aggregate({
          where,
          _count: { _all: true },
          _sum: { speakingSeconds: true },
        }),
        prisma.dialerCallLog.count({
          where: { ...where, speakingSeconds: { gt: 0 } },
        }),
        prisma.dialerCallLog.count({ where: { ...where, isDmc: true } }),
        prisma.dialerCallLog.count({ where: { ...where, isConversion: true } }),
        prisma.dialerCallLog.groupBy({
          by: ["qualificationName"],
          where: { ...where, qualificationName: { not: null } },
          _count: { _all: true },
          orderBy: { _count: { qualificationName: "desc" } },
          take: 10,
        }),
      ])

    return {
      totalCalls: aggregate._count._all,
      connectedCalls,
      dmcCalls,
      conversionCalls,
      totalSpeakingSeconds: aggregate._sum.speakingSeconds ?? 0,
      byQualification: qualificationGroups.map((group) => ({
        name: group.qualificationName ?? "Sem qualificação",
        count: group._count._all,
      })),
    }
  }

  async listCallLogsForTeam(
    teamId: string,
    filters: {
      readonly from?: Date
      readonly to?: Date
      readonly search?: string
      readonly page: number
      readonly pageSize: number
    },
  ): Promise<{ readonly items: DialerCallLogRecord[]; readonly total: number }> {
    const searchTrimmed = filters.search?.trim()
    const where: Prisma.DialerCallLogWhereInput = {
      teamId,
      ...(filters.from || filters.to
        ? {
            startedAt: {
              ...(filters.from ? { gte: filters.from } : {}),
              ...(filters.to ? { lte: filters.to } : {}),
            },
          }
        : {}),
      ...(searchTrimmed
        ? {
            OR: [
              { phone: { contains: searchTrimmed, mode: "insensitive" } },
              { qualificationName: { contains: searchTrimmed, mode: "insensitive" } },
              { externalCallSid: { contains: searchTrimmed, mode: "insensitive" } },
            ],
          }
        : {}),
    }

    const skip = Math.max(0, (filters.page - 1) * filters.pageSize)
    const [items, total] = await Promise.all([
      prisma.dialerCallLog.findMany({
        where,
        select: CALL_LOG_SELECT,
        orderBy: { startedAt: "desc" },
        skip,
        take: filters.pageSize,
      }),
      prisma.dialerCallLog.count({ where }),
    ])

    return { items, total }
  }

  async listAgentMetricsFromCallLogs(
    teamId: string,
    from: Date,
    to: Date,
  ): Promise<
    Array<{
      readonly externalAgentId: number
      readonly profileId: string | null
      readonly totalCalls: number
      readonly connectedCalls: number
      readonly dmcCalls: number
      readonly conversionCalls: number
      readonly totalSpeakingSeconds: number
    }>
  > {
    const rows = await prisma.dialerCallLog.findMany({
      where: {
        teamId,
        externalAgentId: { not: null },
        startedAt: { gte: from, lte: to },
      },
      select: {
        externalAgentId: true,
        profileId: true,
        speakingSeconds: true,
        isDmc: true,
        isConversion: true,
      },
    })

    const map = new Map<
      number,
      {
        externalAgentId: number
        profileId: string | null
        totalCalls: number
        connectedCalls: number
        dmcCalls: number
        conversionCalls: number
        totalSpeakingSeconds: number
      }
    >()

    for (const row of rows) {
      if (row.externalAgentId === null) continue
      const current = map.get(row.externalAgentId) ?? {
        externalAgentId: row.externalAgentId,
        profileId: row.profileId,
        totalCalls: 0,
        connectedCalls: 0,
        dmcCalls: 0,
        conversionCalls: 0,
        totalSpeakingSeconds: 0,
      }
      current.totalCalls += 1
      if (row.speakingSeconds > 0) current.connectedCalls += 1
      if (row.isDmc) current.dmcCalls += 1
      if (row.isConversion) current.conversionCalls += 1
      current.totalSpeakingSeconds += row.speakingSeconds
      if (!current.profileId && row.profileId) current.profileId = row.profileId
      map.set(row.externalAgentId, current)
    }

    return Array.from(map.values())
  }

  async getRadarRuleSet(teamId: string): Promise<Record<string, unknown> | null> {
    const row = await prisma.dialerRadarRuleSet.findUnique({
      where: { teamId },
      select: { rulesJson: true },
    })
    if (!row || !row.rulesJson || typeof row.rulesJson !== "object" || Array.isArray(row.rulesJson)) {
      return null
    }
    return row.rulesJson as Record<string, unknown>
  }

  async upsertRadarRuleSet(
    teamId: string,
    rulesJson: Record<string, unknown>,
    updatedByProfileId: string,
  ): Promise<Record<string, unknown>> {
    const saved = await prisma.dialerRadarRuleSet.upsert({
      where: { teamId },
      create: {
        teamId,
        rulesJson: rulesJson as Prisma.InputJsonValue,
        updatedByProfileId,
      },
      update: {
        rulesJson: rulesJson as Prisma.InputJsonValue,
        updatedByProfileId,
      },
      select: { rulesJson: true },
    })
    return saved.rulesJson as Record<string, unknown>
  }

  async listEnabledTeamConfigs(): Promise<DialerTeamConfigRecord[]> {
    return prisma.dialerTeamConfig.findMany({
      where: { isEnabled: true },
      select: TEAM_CONFIG_SELECT,
      orderBy: { createdAt: "asc" },
    })
  }

  async listCallLogsForTeamRange(
    teamId: string,
    from: Date,
    to: Date,
    options?: {
      readonly onlyConversions?: boolean
      readonly minSpeakingSeconds?: number
      readonly limit?: number | null
    },
  ): Promise<DialerCallLogRecord[]> {
    const where: Prisma.DialerCallLogWhereInput = {
      teamId,
      startedAt: { gte: from, lte: to },
      ...(options?.onlyConversions ? { isConversion: true } : {}),
      ...(options?.minSpeakingSeconds !== undefined
        ? { speakingSeconds: { gte: options.minSpeakingSeconds } }
        : {}),
    }

    return prisma.dialerCallLog.findMany({
      where,
      orderBy: { startedAt: "desc" },
      ...(options?.limit === null ? {} : { take: options?.limit ?? 500 }),
    })
  }

  async upsertDailyAgentSnapshot(input: {
    readonly teamId: string
    readonly profileId: string | null
    readonly externalAgentId: number
    readonly snapshotDate: Date
    readonly loggedSeconds: number
    readonly speakingSeconds: number
    readonly idleSeconds: number
    readonly acwSeconds: number
    readonly breakSeconds: number
    readonly totalCalls: number
    readonly connectedCalls: number
    readonly dmcCount: number
    readonly conversionCount: number
  }): Promise<void> {
    await prisma.dialerDailyAgentSnapshot.upsert({
      where: {
        teamId_externalAgentId_snapshotDate: {
          teamId: input.teamId,
          externalAgentId: input.externalAgentId,
          snapshotDate: input.snapshotDate,
        },
      },
      create: {
        teamId: input.teamId,
        profileId: input.profileId,
        externalAgentId: input.externalAgentId,
        snapshotDate: input.snapshotDate,
        loggedSeconds: input.loggedSeconds,
        speakingSeconds: input.speakingSeconds,
        idleSeconds: input.idleSeconds,
        acwSeconds: input.acwSeconds,
        breakSeconds: input.breakSeconds,
        totalCalls: input.totalCalls,
        connectedCalls: input.connectedCalls,
        dmcCount: input.dmcCount,
        conversionCount: input.conversionCount,
      },
      update: {
        profileId: input.profileId,
        loggedSeconds: input.loggedSeconds,
        speakingSeconds: input.speakingSeconds,
        idleSeconds: input.idleSeconds,
        acwSeconds: input.acwSeconds,
        breakSeconds: input.breakSeconds,
        totalCalls: input.totalCalls,
        connectedCalls: input.connectedCalls,
        dmcCount: input.dmcCount,
        conversionCount: input.conversionCount,
      },
      select: { id: true },
    })
  }

  async listDailySnapshotsForTeam(
    teamId: string,
    from: Date,
    to: Date,
  ): Promise<
    Array<{
      readonly id: string
      readonly teamId: string
      readonly profileId: string | null
      readonly externalAgentId: number
      readonly snapshotDate: Date
      readonly loggedSeconds: number
      readonly speakingSeconds: number
      readonly idleSeconds: number
      readonly acwSeconds: number
      readonly breakSeconds: number
      readonly totalCalls: number
      readonly connectedCalls: number
      readonly dmcCount: number
      readonly conversionCount: number
    }>
  > {
    return prisma.dialerDailyAgentSnapshot.findMany({
      where: {
        teamId,
        snapshotDate: { gte: from, lte: to },
      },
      orderBy: [{ snapshotDate: "desc" }, { conversionCount: "desc" }],
    })
  }

  async listProfileNamesByIds(profileIds: string[]): Promise<Record<string, string>> {
    const uniqueIds = Array.from(new Set(profileIds.filter(Boolean)))
    if (uniqueIds.length === 0) return {}

    const rows = await prisma.profile.findMany({
      where: { id: { in: uniqueIds } },
      select: { id: true, fullName: true, email: true },
    })

    const result: Record<string, string> = {}
    for (const row of rows) {
      result[row.id] = row.fullName?.trim() || row.email
    }
    return result
  }
}

export const dialerRepository = new DialerRepository()
