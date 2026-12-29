import type {
  DirectoryAccount,
  DirectoryMembershipRecord,
  DirectoryPendingPayment,
  DirectoryPersonRecord,
  DirectoryTeamRecord,
  ITeamDirectoryRepository,
} from "@/app/api/infra/data/repositories/teamDirectory/ITeamDirectoryRepository"
import type {
  EmailUsage,
  ITeamRegistrationRepository,
  RegistrationRequestRecord,
} from "@/app/api/infra/data/repositories/teamRegistration/ITeamRegistrationRepository"
import type { ITeamMemberAccessHistoryRepository } from "@/app/api/infra/data/repositories/teamMemberAccessHistory/ITeamMemberAccessHistoryRepository"
import type { BillingSummary } from "@/app/api/shared/billing/billingConfig"
import type {
  DirectoryActor,
  DirectoryScope,
  ITeamDirectoryScopeService,
} from "@/app/api/services/teamDirectory/TeamDirectoryScopeService"
import { isCorretorStudioStaffEmail } from "@/lib/backoffice/email-domain"
import { toPermissionList, type TeamFunction } from "@/lib/teams/team-access"
import { resolveTeamColor, resolveTeamIcon } from "@/lib/teams/team-appearance"
import { registrationLinkPath } from "@/lib/teams/team-registration"
import type {
  DirectoryAccessSummary,
  DirectoryPayment,
  DirectorySeats,
  DirectoryTeam,
  DirectoryUser,
  RegistrationConflict,
  TeamDirectory,
} from "@/lib/teams/team-directory"
import { Output } from "@/lib/output"
import { directoryFailure, directorySuccess, type DirectoryResult } from "./directoryResult"
import { canCancelPayment, isPaymentVisible } from "./paymentAccess"

type SeatSummary = Pick<
  BillingSummary,
  | "hasUnlimitedUsers"
  | "hasPermanentSubscription"
  | "usedUserSlots"
  | "totalUserSlots"
  | "availableExtraUsers"
  | "availableExtraTeams"
>

export type GetTeamDirectoryDependencies = {
  scope: ITeamDirectoryScopeService
  directory: ITeamDirectoryRepository
  registration: Pick<ITeamRegistrationRepository, "findActiveLinks" | "findPendingRequests" | "findEmailUsage">
  accessHistory: Pick<ITeamMemberAccessHistoryRepository, "listLatestAccessEmails">
  getSeatSummary: (accountId: string) => Promise<SeatSummary>
  prices: { extraUser: number; extraTeam: number }
  findLastSignIns: (people: DirectoryPersonRecord[]) => Promise<Map<string, string | null>>
}

const DIRECTORY_FORBIDDEN = "Você não tem permissão para gerenciar usuários ou times. Fale com o master da conta."

function canOpenDirectory(scope: DirectoryScope): boolean {
  return scope.isMaster || scope.visibleTeamIds.size > 0
}

/** A conta associada não vê quem é da conta patrocinadora. */
function isSponsorHiddenFrom(account: DirectoryAccount, scope: DirectoryScope, profileId: string): boolean {
  return account.sponsorMasterId === profileId && scope.profileId !== profileId
}

function countByFunction(memberships: DirectoryMembershipRecord[], fn: TeamFunction): number {
  return memberships.filter((membership) => membership.functions.includes(fn)).length
}

function toDirectoryTeam(
  team: DirectoryTeamRecord,
  memberships: DirectoryMembershipRecord[],
  scope: DirectoryScope
): DirectoryTeam {
  return {
    id: team.id,
    name: team.name,
    color: resolveTeamColor(team.color),
    icon: resolveTeamIcon(team.icon),
    memberCount: memberships.length,
    sdrCount: countByFunction(memberships, "SDR"),
    closerCount: countByFunction(memberships, "CLOSER"),
    canManageUsers: scope.userAdminTeamIds.has(team.id),
    canEdit: scope.teamAdminTeamIds.has(team.id),
  }
}

function toDirectoryUser(
  person: DirectoryPersonRecord,
  memberships: DirectoryMembershipRecord[],
  scope: DirectoryScope
): DirectoryUser {
  const visible = memberships.filter((membership) => scope.visibleTeamIds.has(membership.teamId))
  const isMaster = person.id === scope.accountId
  const isSelf = person.id === scope.profileId
  const isManageable = visible.some((membership) => scope.userAdminTeamIds.has(membership.teamId))
  return {
    id: person.id,
    name: person.name,
    email: person.email,
    phone: person.phone,
    avatarUrl: person.avatarUrl,
    isMaster,
    isSelf,
    isLocked: isMaster || isSelf || !isManageable || isCorretorStudioStaffEmail(person.email),
    canEditPerson: person.ownerAccountId === scope.accountId,
    memberships: visible.map((membership) => ({
      teamId: membership.teamId,
      role: membership.role,
      functions: membership.functions,
      permissions: toPermissionList(membership),
    })),
    hiddenTeamsCount: memberships.length - visible.length,
  }
}

function toDirectoryPayment(payment: DirectoryPendingPayment, scope: DirectoryScope): DirectoryPayment {
  const canPay = scope.isMaster && payment.hasCheckout
  return {
    id: payment.id,
    kind: payment.kind,
    name: payment.name,
    hasFailed: payment.hasFailed,
    createdAt: payment.createdAt.toISOString(),
    monthlyPrice: scope.isMaster ? payment.monthlyPrice : null,
    checkoutPath: canPay ? `/addon-checkout/${payment.id}` : null,
    canCancel: canCancelPayment(payment, scope),
  }
}

function resolveConflict(input: {
  request: RegistrationRequestRecord
  usages: EmailUsage[]
  memberIds: ReadonlySet<string>
  accountId: string
}): RegistrationConflict | null {
  const usages = input.usages.filter((usage) => usage.email === input.request.email.toLowerCase())
  if (usages.length === 0) return null
  if (usages.some((usage) => usage.profileId && input.memberIds.has(usage.profileId))) return "member"
  const ownUsage = usages.find((usage) => usage.ownerAccountId === input.accountId)
  if (!ownUsage) return "other"
  return ownUsage.profileId ? "former_member" : "awaiting_payment"
}

export class GetTeamDirectoryUseCase {
  constructor(private readonly dependencies: GetTeamDirectoryDependencies) {}

  async execute(actor: DirectoryActor): Promise<DirectoryResult<TeamDirectory>> {
    const { directory, registration, getSeatSummary } = this.dependencies
    const scope = await this.dependencies.scope.resolve(actor)
    if (!canOpenDirectory(scope)) return directoryFailure(403, DIRECTORY_FORBIDDEN)

    const [account, teams, memberships, payments, links, requests, seatSummary] = await Promise.all([
      directory.findAccount(scope.accountId),
      directory.findTeams(scope.accountId),
      directory.findMemberships(scope.accountId),
      directory.findPendingPayments(scope.accountId),
      registration.findActiveLinks(scope.accountId, new Date()),
      registration.findPendingRequests(scope.accountId),
      getSeatSummary(scope.accountId),
    ])
    if (!account) return directoryFailure(404, "Conta não encontrada")

    const accountMemberships = memberships.filter(
      (membership) => !isSponsorHiddenFrom(account, scope, membership.profileId)
    )
    const visibleRequests = requests.filter((request) => scope.userAdminTeamIds.has(request.teamId))
    const [users, emailUsage] = await Promise.all([
      this.listUsers(scope, accountMemberships),
      registration.findEmailUsage(visibleRequests.map((request) => request.email)),
    ])
    const memberIds = new Set(accountMemberships.map((membership) => membership.profileId))

    const result: TeamDirectory = {
      accountName: account.name,
      viewer: {
        profileId: scope.profileId,
        isMaster: scope.isMaster,
        canManageUsers: scope.userAdminTeamIds.size > 0,
        canManageTeams: scope.isMaster || scope.teamAdminTeamIds.size > 0,
      },
      seats: this.describeSeats(seatSummary, scope),
      teams: teams
        .filter((team) => scope.visibleTeamIds.has(team.id))
        .map((team) =>
          toDirectoryTeam(
            team,
            accountMemberships.filter((membership) => membership.teamId === team.id),
            scope
          )
        ),
      users,
      requests: visibleRequests.map((request) => ({
        id: request.id,
        teamId: request.teamId,
        name: request.fullName,
        email: request.email,
        phone: request.phone,
        createdAt: request.createdAt.toISOString(),
        conflict: resolveConflict({ request, usages: emailUsage, memberIds, accountId: scope.accountId }),
      })),
      links: links
        .filter((link) => scope.userAdminTeamIds.has(link.teamId))
        .map((link) => ({
          id: link.id,
          teamId: link.teamId,
          path: registrationLinkPath(link.token),
          receivedCount: link.receivedCount,
          expiresAt: link.expiresAt.toISOString(),
        })),
      payments: payments
        .filter((payment) => isPaymentVisible(payment, scope))
        .map((payment) => toDirectoryPayment(payment, scope)),
    }
    return directorySuccess(result, new Output(true, [], [], result))
  }

  /** Login de cada pessoa vem de fora do banco: fica separado para a lista abrir sem esperar. */
  async getAccessSummary(actor: DirectoryActor): Promise<DirectoryResult<DirectoryAccessSummary[]>> {
    const { directory, accessHistory, findLastSignIns } = this.dependencies
    const scope = await this.dependencies.scope.resolve(actor)
    if (!canOpenDirectory(scope)) return directoryFailure(403, DIRECTORY_FORBIDDEN)
    const [account, memberships] = await Promise.all([
      directory.findAccount(scope.accountId),
      directory.findMemberships(scope.accountId),
    ])
    if (!account) return directoryFailure(404, "Conta não encontrada")

    const profileIds = memberships
      .filter((membership) => scope.visibleTeamIds.has(membership.teamId))
      .map((membership) => membership.profileId)
      .filter((profileId) => !isSponsorHiddenFrom(account, scope, profileId))
    const people = await directory.findPeople([...new Set(profileIds)])
    const [lastSignIns, lastEmails] = await Promise.all([
      findLastSignIns(people),
      accessHistory.listLatestAccessEmails({
        accountId: scope.accountId,
        profileIds: people.map((person) => person.id),
      }),
    ])
    const summaries = people.map((person) => ({
      profileId: person.id,
      lastSignInAt: lastSignIns.get(person.id) ?? null,
      lastEmail: lastEmails.get(person.id) ?? null,
    }))
    return directorySuccess(summaries, new Output(true, [], [], summaries))
  }

  private async listUsers(scope: DirectoryScope, memberships: DirectoryMembershipRecord[]): Promise<DirectoryUser[]> {
    const visibleIds = new Set(
      memberships
        .filter((membership) => scope.visibleTeamIds.has(membership.teamId))
        .map((membership) => membership.profileId)
    )
    if (scope.isMaster) visibleIds.add(scope.accountId)
    const people = await this.dependencies.directory.findPeople([...visibleIds])
    return people.map((person) =>
      toDirectoryUser(
        person,
        memberships.filter((membership) => membership.profileId === person.id),
        scope
      )
    )
  }

  private describeSeats(summary: SeatSummary, scope: DirectoryScope): DirectorySeats {
    const { prices } = this.dependencies
    const isUnlimited = summary.hasUnlimitedUsers || summary.hasPermanentSubscription
    return {
      used: summary.usedUserSlots,
      total: isUnlimited ? null : summary.totalUserSlots,
      free: isUnlimited ? null : summary.availableExtraUsers,
      hasFreeTeam: summary.hasPermanentSubscription || summary.availableExtraTeams > 0,
      userMonthlyPrice: scope.isMaster ? prices.extraUser : null,
      teamMonthlyPrice: scope.isMaster ? prices.extraTeam : null,
    }
  }
}
