import type { ITeamDirectoryRepository } from "@/app/api/infra/data/repositories/teamDirectory/ITeamDirectoryRepository"

/** O que o gestor autenticado traz do time ativo. Subconjunto de `TeamAccess`. */
export interface DirectoryActor {
  profileId: string
  /** Master da conta do time ativo. */
  managerId: string
  teamId: string
  isMaster: boolean
  canCreateAccountUsers: boolean
  canManageAccountTeams: boolean
  isSupportAccess?: boolean
}

/** Times que o gestor vê e em quais ele mexe nos usuários ou no próprio time. */
export interface DirectoryScope {
  accountId: string
  profileId: string
  isMaster: boolean
  visibleTeamIds: ReadonlySet<string>
  userAdminTeamIds: ReadonlySet<string>
  teamAdminTeamIds: ReadonlySet<string>
}

export interface ITeamDirectoryScopeService {
  resolve(actor: DirectoryActor): Promise<DirectoryScope>
}

function delegatedScope(
  base: Pick<DirectoryScope, "accountId" | "profileId" | "isMaster">,
  { userAdminTeamIds, teamAdminTeamIds }: { userAdminTeamIds: string[]; teamAdminTeamIds: string[] }
): DirectoryScope {
  return {
    ...base,
    visibleTeamIds: new Set([...userAdminTeamIds, ...teamAdminTeamIds]),
    userAdminTeamIds: new Set(userAdminTeamIds),
    teamAdminTeamIds: new Set(teamAdminTeamIds),
  }
}

type ScopeRepository = Pick<ITeamDirectoryRepository, "findTeams" | "findActorMemberships">

/**
 * A delegação vale time a time: quem cadastra usuários no Comercial não mexe no Renovações
 * só por também participar dele. Sem nenhuma delegação, ninguém vê a equipe por esta tela.
 */
export class TeamDirectoryScopeService implements ITeamDirectoryScopeService {
  constructor(private readonly repository: ScopeRepository) {}

  async resolve(actor: DirectoryActor): Promise<DirectoryScope> {
    const base = { accountId: actor.managerId, profileId: actor.profileId, isMaster: actor.isMaster }
    if (actor.isMaster || actor.isSupportAccess) {
      const teamIds = new Set((await this.repository.findTeams(actor.managerId)).map((team) => team.id))
      return { ...base, visibleTeamIds: teamIds, userAdminTeamIds: teamIds, teamAdminTeamIds: teamIds }
    }

    const memberships = await this.repository.findActorMemberships(actor.managerId, actor.profileId)
    if (memberships.length === 0) {
      // Conta patrocinadora: entra no time ativo sem ser membro dele.
      return delegatedScope(base, {
        userAdminTeamIds: actor.canCreateAccountUsers ? [actor.teamId] : [],
        teamAdminTeamIds: actor.canManageAccountTeams ? [actor.teamId] : [],
      })
    }

    const managed = memberships.filter((membership) => membership.role === "manager")
    return delegatedScope(base, {
      userAdminTeamIds: managed.filter((membership) => membership.canCreateAccountUsers).map(({ teamId }) => teamId),
      teamAdminTeamIds: managed.filter((membership) => membership.canManageAccountTeams).map(({ teamId }) => teamId),
    })
  }
}
