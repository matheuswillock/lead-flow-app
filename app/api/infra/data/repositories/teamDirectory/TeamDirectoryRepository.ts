import type { Prisma } from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"
import { escapeLikePattern } from "@/lib/prisma/escape-like-pattern"
import type {
  DirectoryAccount,
  DirectoryActorMembership,
  DirectoryMembershipRecord,
  DirectoryPendingPayment,
  DirectoryPersonRecord,
  DirectoryTeamRecord,
  ITeamDirectoryRepository,
  SaveMembershipParams,
  UpdateTeamAppearanceParams,
} from "./ITeamDirectoryRepository"

function readText(value: Prisma.JsonValue | undefined): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null
}

function readAmount(value: Prisma.JsonValue | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null
}

function toPayloadObject(payload: Prisma.JsonValue): Prisma.JsonObject {
  return payload && typeof payload === "object" && !Array.isArray(payload) ? payload : {}
}

export class TeamDirectoryRepository implements ITeamDirectoryRepository {
  async findAccount(accountId: string): Promise<DirectoryAccount | null> {
    const profile = await prisma.profile.findUnique({
      where: { id: accountId },
      select: { id: true, fullName: true, email: true, sponsorMasterId: true },
    })
    if (!profile) return null
    return { id: profile.id, name: profile.fullName || profile.email, sponsorMasterId: profile.sponsorMasterId }
  }

  async findActorMemberships(accountId: string, profileId: string): Promise<DirectoryActorMembership[]> {
    return prisma.teamMember.findMany({
      where: { profileId, team: { masterId: accountId, deletedAt: null } },
      select: { teamId: true, role: true, canCreateAccountUsers: true, canManageAccountTeams: true },
    })
  }

  async findTeams(accountId: string): Promise<DirectoryTeamRecord[]> {
    return prisma.team.findMany({
      where: { masterId: accountId, deletedAt: null },
      select: { id: true, name: true, color: true, icon: true, isDefault: true },
      orderBy: { name: "asc" },
    })
  }

  async findMemberships(accountId: string): Promise<DirectoryMembershipRecord[]> {
    return prisma.teamMember.findMany({
      where: { team: { masterId: accountId, deletedAt: null } },
      select: {
        teamId: true,
        profileId: true,
        role: true,
        functions: true,
        canCreateAccountUsers: true,
        canManageAccountTeams: true,
        canManageTeamWhatsApp: true,
        canTransferAccountLeads: true,
        canViewAllTeams: true,
      },
      orderBy: { createdAt: "asc" },
    })
  }

  async findPeople(profileIds: string[]): Promise<DirectoryPersonRecord[]> {
    const profiles = await prisma.profile.findMany({
      where: { id: { in: profileIds }, deletedAt: null },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        profileIconUrl: true,
        supabaseId: true,
        managerId: true,
      },
      orderBy: { fullName: "asc" },
    })
    return profiles.map((profile) => ({
      id: profile.id,
      name: profile.fullName || profile.email,
      email: profile.email,
      phone: profile.phone,
      avatarUrl: profile.profileIconUrl,
      supabaseId: profile.supabaseId,
      ownerAccountId: profile.managerId,
    }))
  }

  async findPendingPayments(accountId: string): Promise<DirectoryPendingPayment[]> {
    const [actions, legacyOperators] = await Promise.all([
      prisma.pendingAction.findMany({
        where: {
          masterId: accountId,
          actionType: { in: ["add_user", "create_team"] },
          status: { in: ["pending", "failed"] },
        },
        select: { id: true, actionType: true, status: true, teamId: true, payload: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      }),
      prisma.pendingOperator.findMany({
        where: { managerId: accountId, operatorCreated: false },
        select: { id: true, name: true, email: true, teamId: true, paymentStatus: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      }),
    ])

    const fromActions = actions.map((action): DirectoryPendingPayment => {
      const payload = toPayloadObject(action.payload)
      const isTeam = action.actionType === "create_team"
      return {
        id: action.id,
        kind: isTeam ? "team" : "user",
        name: readText(isTeam ? payload.teamName : payload.name) ?? (isTeam ? "Time novo" : "Usuário novo"),
        email: readText(payload.email),
        teamId: action.teamId,
        monthlyPrice: readAmount(payload.monthlyPrice) ?? readAmount(payload.billingDelta),
        hasFailed: action.status === "failed",
        requestedByProfileId: readText(payload.requestedByProfileId),
        createdAt: action.createdAt,
        hasCheckout: true,
      }
    })
    const fromLegacy = legacyOperators.map((operator): DirectoryPendingPayment => ({
      id: operator.id,
      kind: "user",
      name: operator.name,
      email: operator.email,
      teamId: operator.teamId,
      monthlyPrice: null,
      hasFailed: operator.paymentStatus === "FAILED",
      requestedByProfileId: null,
      createdAt: operator.createdAt,
      hasCheckout: false,
    }))
    return [...fromActions, ...fromLegacy]
  }

  async cancelPendingPayment({ accountId, paymentId }: { accountId: string; paymentId: string }): Promise<boolean> {
    const canceled = await prisma.pendingAction.updateMany({
      where: { id: paymentId, masterId: accountId, status: { in: ["pending", "failed"] } },
      data: { status: "canceled" },
    })
    if (canceled.count > 0) return true
    const legacy = await prisma.pendingOperator.deleteMany({
      where: { id: paymentId, managerId: accountId, operatorCreated: false },
    })
    return legacy.count > 0
  }

  async isEmailTakenByAnother(email: string, profileId: string): Promise<boolean> {
    const owner = await prisma.profile.findFirst({
      where: { email: { equals: escapeLikePattern(email), mode: "insensitive" }, id: { not: profileId } },
      select: { id: true },
    })
    return owner !== null
  }

  async saveMembership(params: SaveMembershipParams): Promise<{ id: string }> {
    const { teamId, profileId, ...access } = params
    return prisma.teamMember.upsert({
      where: { teamId_profileId: { teamId, profileId } },
      create: { teamId, profileId, ...access },
      update: access,
      select: { id: true },
    })
  }

  async updateTeamAppearance(params: UpdateTeamAppearanceParams): Promise<void> {
    await prisma.team.update({
      where: { id: params.teamId },
      data: { name: params.name, color: params.color, icon: params.icon },
    })
  }
}

export const teamDirectoryRepository = new TeamDirectoryRepository()
