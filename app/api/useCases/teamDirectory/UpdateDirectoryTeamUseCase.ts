import type {
  DirectoryMembershipRecord,
  ITeamDirectoryRepository,
} from "@/app/api/infra/data/repositories/teamDirectory/ITeamDirectoryRepository"
import type { AuditLogWriter } from "@/app/api/useCases/audit/AuditLogWriter"
import { buildAuditActorMetadata } from "@/app/api/useCases/audit/auditActor"
import type {
  DirectoryActor,
  DirectoryScope,
  ITeamDirectoryScopeService,
} from "@/app/api/services/teamDirectory/TeamDirectoryScopeService"
import type { ITeamMembershipService } from "@/app/api/services/teamDirectory/TeamMembershipService"
import { isCorretorStudioStaffEmail } from "@/lib/backoffice/email-domain"
import { toPermissionFlags, toPermissionList, type TeamAccessInput, type TeamLevel } from "@/lib/teams/team-access"
import type { TeamColorKey, TeamIconKey } from "@/lib/teams/team-appearance"
import { Output } from "@/lib/output"
import { directoryFailure, directorySuccess, type DirectoryResult } from "./directoryResult"

export type DirectoryTeamMemberInput = { profileId: string; role: TeamLevel }

export type UpdateDirectoryTeamInput = {
  actor: DirectoryActor
  teamId: string
  name: string
  color: TeamColorKey
  icon: TeamIconKey
  /** Ausente quando o gestor edita o time mas não cadastra usuários. */
  members?: DirectoryTeamMemberInput[]
}

export type UpdateDirectoryTeamDependencies = {
  scope: ITeamDirectoryScopeService
  directory: Pick<
    ITeamDirectoryRepository,
    "findTeams" | "findMemberships" | "findPeople" | "updateTeamAppearance"
  >
  memberships: ITeamMembershipService
  audit: Pick<AuditLogWriter, "logAudit">
}

type MemberChanges = {
  saved: Array<{ access: TeamAccessInput; profileId: string; current: DirectoryMembershipRecord | undefined }>
  removed: DirectoryMembershipRecord[]
}

/** Quem entra pelo time traz as funções que já exerce em outro; o detalhe fica na edição do usuário. */
function toTeamAccess(
  teamId: string,
  member: DirectoryTeamMemberInput,
  accountMemberships: DirectoryMembershipRecord[]
): TeamAccessInput {
  const own = accountMemberships.filter((membership) => membership.profileId === member.profileId)
  const current = own.find((membership) => membership.teamId === teamId)
  const keptPermissions = current ? toPermissionFlags(member.role, toPermissionList(current)) : {}
  return {
    teamId,
    role: member.role,
    functions: (current ?? own[0])?.functions ?? [],
    permissions: toPermissionList(keptPermissions),
  }
}

export class UpdateDirectoryTeamUseCase {
  constructor(private readonly dependencies: UpdateDirectoryTeamDependencies) {}

  async execute(input: UpdateDirectoryTeamInput): Promise<DirectoryResult> {
    const scope = await this.dependencies.scope.resolve(input.actor)
    if (!scope.teamAdminTeamIds.has(input.teamId)) return directoryFailure(403, "Você não gerencia este time")

    const team = (await this.dependencies.directory.findTeams(scope.accountId)).find(({ id }) => id === input.teamId)
    if (!team) return directoryFailure(404, "Time não encontrado")

    const planned = input.members ? await this.planMembers(scope, input.teamId, input.members) : null
    if (planned && "failure" in planned) return planned.failure

    const after = { name: input.name, color: input.color, icon: input.icon }
    await this.dependencies.directory.updateTeamAppearance({ teamId: input.teamId, ...after })
    await this.dependencies.audit.logAudit({
      entityType: "TEAM",
      entityId: input.teamId,
      action: "UPDATE",
      actorProfileId: scope.profileId,
      before: { name: team.name, color: team.color, icon: team.icon },
      after,
      metadata: buildAuditActorMetadata({ profileId: scope.profileId }, { teamId: input.teamId }),
    })
    if (planned) await this.applyMembers(scope, input.name, planned.changes)
    return directorySuccess(null, new Output(true, ["Time atualizado."], [], null), [input.teamId])
  }

  private async planMembers(
    scope: DirectoryScope,
    teamId: string,
    members: DirectoryTeamMemberInput[]
  ): Promise<{ changes: MemberChanges } | { failure: DirectoryResult }> {
    if (!scope.userAdminTeamIds.has(teamId)) {
      return { failure: directoryFailure(403, "Você não gerencia os usuários deste time") }
    }
    const memberships = await this.dependencies.directory.findMemberships(scope.accountId)
    const editableIds = await this.findEditableIds(scope, memberships)
    if (members.some((member) => !editableIds.has(member.profileId))) {
      return { failure: directoryFailure(403, "A lista tem alguém que você não pode alterar. Atualize a página") }
    }

    const current = memberships.filter(
      (membership) => membership.teamId === teamId && editableIds.has(membership.profileId)
    )
    const removed = current.filter(
      (membership) => !members.some((member) => member.profileId === membership.profileId)
    )
    const leavesWithoutTeam = removed.some(
      ({ profileId }) => !memberships.some((other) => other.profileId === profileId && other.teamId !== teamId)
    )
    if (leavesWithoutTeam) {
      return {
        failure: directoryFailure(
          400,
          "Alguém ficaria sem time. Adicione a pessoa a outro time antes, ou remova em Usuários"
        ),
      }
    }
    return {
      changes: {
        saved: members.map((member) => ({
          profileId: member.profileId,
          access: toTeamAccess(teamId, member, memberships),
          current: current.find((membership) => membership.profileId === member.profileId),
        })),
        removed,
      },
    }
  }

  /** Quem o gestor já enxerga em algum time dele. Master, ele mesmo e a equipe de suporte ficam como estão. */
  private async findEditableIds(
    scope: DirectoryScope,
    memberships: DirectoryMembershipRecord[]
  ): Promise<Set<string>> {
    const visibleIds = memberships
      .filter((membership) => scope.visibleTeamIds.has(membership.teamId))
      .map((membership) => membership.profileId)
      .filter((profileId) => profileId !== scope.accountId && profileId !== scope.profileId)
    const people = await this.dependencies.directory.findPeople([...new Set(visibleIds)])
    return new Set(people.filter((person) => !isCorretorStudioStaffEmail(person.email)).map((person) => person.id))
  }

  private async applyMembers(scope: DirectoryScope, teamName: string, changes: MemberChanges): Promise<void> {
    const [person] = await this.dependencies.directory.findPeople([scope.profileId])
    const actor = { scope, name: person?.name ?? "Gestor da conta" }
    for (const change of changes.saved) {
      await this.dependencies.memberships.save({ actor, teamName, ...change })
    }
    for (const current of changes.removed) {
      await this.dependencies.memberships.remove({ actor, current })
    }
  }
}
