import { randomBytes } from "node:crypto"
import type { DirectoryPersonRecord } from "@/app/api/infra/data/repositories/teamDirectory/ITeamDirectoryRepository"
import { teamDirectoryRepository } from "@/app/api/infra/data/repositories/teamDirectory/TeamDirectoryRepository"
import { profileRepository } from "@/app/api/infra/data/repositories/profile/ProfileRepository"
import { teamMemberAccessHistoryRepository } from "@/app/api/infra/data/repositories/teamMemberAccessHistory/TeamMemberAccessHistoryRepository"
import { teamRegistrationRepository } from "@/app/api/infra/data/repositories/teamRegistration/TeamRegistrationRepository"
import { BILLING_PRICES, getBillingSummary } from "@/app/api/services/billing/TeamBillingService"
import { notificationService } from "@/app/api/services/notifications/NotificationService"
import { TeamDirectoryScopeService } from "@/app/api/services/teamDirectory/TeamDirectoryScopeService"
import { TeamMembershipService } from "@/app/api/services/teamDirectory/TeamMembershipService"
import { auditLogWriter } from "@/app/api/useCases/audit/AuditLogWriter"
import { managerAccountUsersUseCase } from "@/app/api/useCases/managerAccountUsers/ManagerAccountUsersUseCase"
import { ManageTeamRegistrationUseCase } from "@/app/api/useCases/teamRegistration/ManageTeamRegistrationUseCase"
import { PublicTeamRegistrationUseCase } from "@/app/api/useCases/teamRegistration/PublicTeamRegistrationUseCase"
import { resolveBackofficeMemberAccess } from "@/lib/backoffice-member-access"
import { CancelDirectoryPaymentUseCase } from "./CancelDirectoryPaymentUseCase"
import { GetTeamDirectoryUseCase } from "./GetTeamDirectoryUseCase"
import { ManageDirectoryUserUseCase } from "./ManageDirectoryUserUseCase"
import { UpdateDirectoryTeamUseCase } from "./UpdateDirectoryTeamUseCase"

async function findLastSignIns(people: DirectoryPersonRecord[]): Promise<Map<string, string | null>> {
  const snapshots = await resolveBackofficeMemberAccess(
    people.map((person) => ({
      profileId: person.id,
      supabaseId: person.supabaseId,
      email: person.email,
      fullName: person.name,
      role: "operator",
    }))
  )
  return new Map([...snapshots].map(([profileId, snapshot]) => [profileId, snapshot.lastSignInAt]))
}

const scope = new TeamDirectoryScopeService(teamDirectoryRepository)
const memberships = new TeamMembershipService({
  repository: teamDirectoryRepository,
  accountUsers: managerAccountUsersUseCase,
  notifications: notificationService,
  audit: auditLogWriter,
})

export const getTeamDirectoryUseCase = new GetTeamDirectoryUseCase({
  scope,
  directory: teamDirectoryRepository,
  registration: teamRegistrationRepository,
  accessHistory: teamMemberAccessHistoryRepository,
  getSeatSummary: getBillingSummary,
  prices: BILLING_PRICES,
  findLastSignIns,
})

export const cancelDirectoryPaymentUseCase = new CancelDirectoryPaymentUseCase({
  scope,
  directory: teamDirectoryRepository,
})

export const manageDirectoryUserUseCase = new ManageDirectoryUserUseCase({
  scope,
  directory: teamDirectoryRepository,
  profiles: profileRepository,
  memberships,
  accountUsers: managerAccountUsersUseCase,
})

export const updateDirectoryTeamUseCase = new UpdateDirectoryTeamUseCase({
  scope,
  directory: teamDirectoryRepository,
  memberships,
  audit: auditLogWriter,
})

export const manageTeamRegistrationUseCase = new ManageTeamRegistrationUseCase({
  scope,
  registration: teamRegistrationRepository,
  users: manageDirectoryUserUseCase,
  generateToken: () => randomBytes(18).toString("base64url"),
})

export const publicTeamRegistrationUseCase = new PublicTeamRegistrationUseCase(teamRegistrationRepository)
