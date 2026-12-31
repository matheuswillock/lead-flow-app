import { NotificationType } from "@prisma/client"
import type {
  DirectoryMembershipRecord,
  ITeamDirectoryRepository,
} from "@/app/api/infra/data/repositories/teamDirectory/ITeamDirectoryRepository"
import type { AuditLogWriter } from "@/app/api/useCases/audit/AuditLogWriter"
import { buildAuditActorMetadata } from "@/app/api/useCases/audit/auditActor"
import type {
  AccountUserNotificationPort,
  IManagerAccountUsersUseCase,
} from "@/app/api/useCases/managerAccountUsers/IManagerAccountUsersUseCase"
import { hasSameItems, toPermissionFlags, toPermissionList, type TeamAccessInput } from "@/lib/teams/team-access"
import type { DirectoryScope } from "./TeamDirectoryScopeService"

export interface MembershipActor {
  scope: DirectoryScope
  name: string
}

export interface SaveMembershipInput {
  actor: MembershipActor
  profileId: string
  access: TeamAccessInput
  current: DirectoryMembershipRecord | undefined
  teamName: string
}

export interface RemoveMembershipInput {
  actor: MembershipActor
  current: DirectoryMembershipRecord
}

export interface ITeamMembershipService {
  save(input: SaveMembershipInput): Promise<void>
  remove(input: RemoveMembershipInput): Promise<void>
}

export type TeamMembershipDependencies = {
  repository: Pick<ITeamDirectoryRepository, "saveMembership">
  accountUsers: Pick<IManagerAccountUsersUseCase, "removeAccountUser">
  notifications: AccountUserNotificationPort
  audit: Pick<AuditLogWriter, "logAudit">
}

function isUnchanged(current: DirectoryMembershipRecord, access: TeamAccessInput): boolean {
  return (
    current.role === access.role &&
    hasSameItems(current.functions, access.functions) &&
    hasSameItems(toPermissionList(current), access.permissions)
  )
}

/** Entrada, mudança e saída de uma pessoa em UM time, com aviso e registro de quem fez. */
export class TeamMembershipService implements ITeamMembershipService {
  constructor(private readonly dependencies: TeamMembershipDependencies) {}

  async save(input: SaveMembershipInput): Promise<void> {
    const { actor, profileId, access, current } = input
    if (current && isUnchanged(current, access)) return

    const after = {
      role: access.role,
      functions: access.functions,
      ...toPermissionFlags(access.role, access.permissions),
    }
    const saved = await this.dependencies.repository.saveMembership({ teamId: access.teamId, profileId, ...after })
    await this.dependencies.audit.logAudit({
      entityType: "TEAM_MEMBER",
      entityId: saved.id,
      action: current ? "UPDATE" : "CREATE",
      actorProfileId: actor.scope.profileId,
      before: current ?? null,
      after: { teamId: access.teamId, profileId, ...after },
      metadata: buildAuditActorMetadata({ profileId: actor.scope.profileId }, { teamId: access.teamId, profileId }),
    })
    if (!current) await this.notifyAdded(input)
  }

  async remove({ actor, current }: RemoveMembershipInput): Promise<void> {
    const { scope } = actor
    const { output } = await this.dependencies.accountUsers.removeAccountUser({
      ctx: {
        teamId: current.teamId,
        profileId: scope.profileId,
        managerId: scope.accountId,
        isMaster: scope.isMaster,
      },
      userId: current.profileId,
    })
    if (!output.isValid) throw new Error(output.errorMessages[0] ?? "Falha ao remover o usuário do time")

    await this.dependencies.audit.logAudit({
      entityType: "TEAM_MEMBER",
      entityId: current.profileId,
      action: "DELETE",
      actorProfileId: scope.profileId,
      before: current,
      after: null,
      metadata: buildAuditActorMetadata(
        { profileId: scope.profileId },
        { teamId: current.teamId, profileId: current.profileId }
      ),
    })
  }

  /** A pessoa já entrou no time: um aviso que falha não desfaz isso. */
  private async notifyAdded({ actor, profileId, access, teamName }: SaveMembershipInput): Promise<void> {
    try {
      await this.dependencies.notifications.createTeamMembershipNotification({
        type: NotificationType.TEAM_MEMBER_ADDED,
        recipientProfileId: profileId,
        actorProfileId: actor.scope.profileId,
        actorName: actor.name,
        teamId: access.teamId,
        teamName,
      })
    } catch (error) {
      console.error("[TeamMembershipService][notifyAdded]", {
        message: error instanceof Error ? error.message : "unknown",
      })
    }
  }
}
