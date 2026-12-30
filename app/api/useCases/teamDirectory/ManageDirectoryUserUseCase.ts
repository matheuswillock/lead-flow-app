import type {
  DirectoryMembershipRecord,
  DirectoryPersonRecord,
  ITeamDirectoryRepository,
} from "@/app/api/infra/data/repositories/teamDirectory/ITeamDirectoryRepository"
import type { IProfileRepository } from "@/app/api/infra/data/repositories/profile/IProfileRepository"
import type {
  DirectoryActor,
  DirectoryScope,
  ITeamDirectoryScopeService,
} from "@/app/api/services/teamDirectory/TeamDirectoryScopeService"
import type { ITeamMembershipService, MembershipActor } from "@/app/api/services/teamDirectory/TeamMembershipService"
import type { IManagerAccountUsersUseCase } from "@/app/api/useCases/managerAccountUsers/IManagerAccountUsersUseCase"
import { isCorretorStudioStaffEmail } from "@/lib/backoffice/email-domain"
import { unmask } from "@/lib/masks"
import {
  hasSameItems,
  toPermissionFlags,
  toPermissionList,
  type TeamAccessInput,
  type TeamPermission,
} from "@/lib/teams/team-access"
import type { UserCreationOutcome } from "@/lib/teams/team-directory"
import type { PersonData } from "@/lib/teams/team-registration"
import { Output } from "@/lib/output"
import { directoryFailure, directorySuccess, type DirectoryResult } from "./directoryResult"

const MESSAGES = {
  notFound: "Usuário não encontrado nos times que você gerencia",
  locked: "Este usuário não pode ser alterado por aqui",
  teamOutOfScope: "Você não gerencia os usuários deste time",
  masterOnlyPermissions: "Só o master da conta pode alterar as permissões",
  needsTeam: "Escolha pelo menos um time. Para tirar a pessoa da conta, use Remover",
  emailInUse: "Este e-mail já está em uso.",
  externalPerson: "Os dados desta pessoa pertencem a outra conta. Aqui você altera só o acesso aos times",
  profileNotSaved: "Não foi possível salvar os dados do usuário",
} as const

export type ManageDirectoryUserDependencies = {
  scope: ITeamDirectoryScopeService
  directory: Pick<
    ITeamDirectoryRepository,
    "findTeams" | "findMemberships" | "findPeople" | "isEmailTakenByAnother"
  >
  profiles: Pick<IProfileRepository, "updateProfileById">
  memberships: ITeamMembershipService
  accountUsers: Pick<IManagerAccountUsersUseCase, "createAccountUser">
}

export type CreateDirectoryUserInput = {
  actor: DirectoryActor
  person: PersonData
  access: TeamAccessInput
}

export type UpdateDirectoryUserInput = {
  actor: DirectoryActor
  userId: string
  /** Ausente quando só o acesso muda (ex.: pessoa de outra conta). */
  person?: PersonData
  memberships: TeamAccessInput[]
}

type EditableUser = {
  person: DirectoryPersonRecord
  /** Vínculos que este gestor pode mudar. */
  managed: DirectoryMembershipRecord[]
  hasOtherTeams: boolean
}

function hasPersonChanges(current: DirectoryPersonRecord, next: PersonData): boolean {
  return current.name !== next.name || current.email !== next.email || unmask(current.phone ?? "") !== unmask(next.phone)
}

/** Fora o master, ninguém concede nem retira permissão: elas só podem voltar como estavam. */
function keepsPermissions(current: DirectoryMembershipRecord | undefined, access: TeamAccessInput): boolean {
  const kept: TeamPermission[] = current
    ? toPermissionList(toPermissionFlags(access.role, toPermissionList(current)))
    : []
  return hasSameItems(kept, access.permissions)
}

export class ManageDirectoryUserUseCase {
  constructor(private readonly dependencies: ManageDirectoryUserDependencies) {}

  async create(input: CreateDirectoryUserInput): Promise<DirectoryResult<UserCreationOutcome>> {
    const { actor, person, access } = input
    const scope = await this.dependencies.scope.resolve(actor)
    if (!scope.userAdminTeamIds.has(access.teamId)) return directoryFailure(403, MESSAGES.teamOutOfScope)
    if (!scope.isMaster && access.permissions.length > 0) return directoryFailure(403, MESSAGES.masterOnlyPermissions)

    const { output, status } = await this.dependencies.accountUsers.createAccountUser({
      ctx: {
        teamId: access.teamId,
        profileId: scope.profileId,
        managerId: scope.accountId,
        isMaster: scope.isMaster,
      },
      userData: {
        ...person,
        role: access.role,
        functions: access.functions,
        ...(scope.isMaster ? toPermissionFlags(access.role, access.permissions) : {}),
      },
    })
    if (!output.isValid) return { output, status, data: null, changedTeamIds: [] }

    const isPending = status === 202
    const outcome: UserCreationOutcome = {
      status: isPending ? "pending_payment" : "created",
      checkoutPath: isPending && scope.isMaster ? `/addon-checkout/${output.result.pendingActionId}` : null,
    }
    return directorySuccess(
      outcome,
      new Output(true, output.successMessages, [], outcome),
      isPending ? [] : [access.teamId]
    )
  }

  async update(input: UpdateDirectoryUserInput): Promise<DirectoryResult> {
    const { actor, userId, person, memberships } = input
    const scope = await this.dependencies.scope.resolve(actor)
    const editable = await this.findEditableUser(scope, userId)
    if ("failure" in editable) return editable.failure

    const refusal =
      this.findAccessRefusal(scope, editable.user, memberships) ?? (await this.findPersonRefusal(scope, editable.user, person))
    if (refusal) return refusal

    if (person && hasPersonChanges(editable.user.person, person)) {
      const saved = await this.dependencies.profiles.updateProfileById(userId, {
        fullName: person.name,
        phone: person.phone,
        phoneCountry: "BR",
        email: person.email,
      })
      if (!saved) return directoryFailure(500, MESSAGES.profileNotSaved)
    }
    await this.applyMemberships({ actor, scope, userId, managed: editable.user.managed, next: memberships })

    const changedTeamIds = new Set([...editable.user.managed, ...memberships].map((membership) => membership.teamId))
    return directorySuccess(null, new Output(true, ["Alterações salvas."], [], null), [...changedTeamIds])
  }

  async remove(input: { actor: DirectoryActor; userId: string }): Promise<DirectoryResult> {
    const scope = await this.dependencies.scope.resolve(input.actor)
    const editable = await this.findEditableUser(scope, input.userId)
    if ("failure" in editable) return editable.failure

    const membershipActor = await this.describeActor(scope)
    for (const current of editable.user.managed) {
      await this.dependencies.memberships.remove({ actor: membershipActor, current })
    }
    return directorySuccess(
      null,
      new Output(true, [`${editable.user.person.name} foi removido.`], [], null),
      editable.user.managed.map((membership) => membership.teamId)
    )
  }

  private async findEditableUser(
    scope: DirectoryScope,
    userId: string
  ): Promise<{ user: EditableUser } | { failure: DirectoryResult }> {
    if (userId === scope.accountId || userId === scope.profileId) {
      return { failure: directoryFailure(403, MESSAGES.locked) }
    }
    const [memberships, [person]] = await Promise.all([
      this.dependencies.directory.findMemberships(scope.accountId),
      this.dependencies.directory.findPeople([userId]),
    ])
    const own = memberships.filter((membership) => membership.profileId === userId)
    const managed = own.filter((membership) => scope.userAdminTeamIds.has(membership.teamId))
    if (!person || managed.length === 0) return { failure: directoryFailure(404, MESSAGES.notFound) }
    if (isCorretorStudioStaffEmail(person.email)) return { failure: directoryFailure(403, MESSAGES.locked) }
    return { user: { person, managed, hasOtherTeams: own.length > managed.length } }
  }

  private findAccessRefusal(
    scope: DirectoryScope,
    user: EditableUser,
    next: TeamAccessInput[]
  ): DirectoryResult | null {
    if (next.length === 0 && !user.hasOtherTeams) return directoryFailure(400, MESSAGES.needsTeam)
    if (next.some((access) => !scope.userAdminTeamIds.has(access.teamId))) {
      return directoryFailure(403, MESSAGES.teamOutOfScope)
    }
    const hasPermissionChange = next.some(
      (access) => !keepsPermissions(user.managed.find((current) => current.teamId === access.teamId), access)
    )
    return !scope.isMaster && hasPermissionChange ? directoryFailure(403, MESSAGES.masterOnlyPermissions) : null
  }

  private async findPersonRefusal(
    scope: DirectoryScope,
    { person: current }: EditableUser,
    next: PersonData | undefined
  ): Promise<DirectoryResult | null> {
    if (!next || !hasPersonChanges(current, next)) return null
    if (current.ownerAccountId !== scope.accountId) return directoryFailure(403, MESSAGES.externalPerson)
    if (current.email === next.email) return null
    const isTaken = await this.dependencies.directory.isEmailTakenByAnother(next.email, current.id)
    return isTaken ? directoryFailure(409, MESSAGES.emailInUse) : null
  }

  /** Entradas antes das saídas: quem muda de time nunca fica sem nenhum, o que derrubaria a sessão. */
  private async applyMemberships(input: {
    actor: DirectoryActor
    scope: DirectoryScope
    userId: string
    managed: DirectoryMembershipRecord[]
    next: TeamAccessInput[]
  }): Promise<void> {
    const [actor, teams] = await Promise.all([
      this.describeActor(input.scope),
      this.dependencies.directory.findTeams(input.scope.accountId),
    ])
    const teamNames = new Map(teams.map((team) => [team.id, team.name]))
    for (const access of input.next) {
      await this.dependencies.memberships.save({
        actor,
        profileId: input.userId,
        access,
        current: input.managed.find((membership) => membership.teamId === access.teamId),
        teamName: teamNames.get(access.teamId) ?? "time",
      })
    }
    const keptTeamIds = new Set(input.next.map((access) => access.teamId))
    for (const current of input.managed.filter((membership) => !keptTeamIds.has(membership.teamId))) {
      await this.dependencies.memberships.remove({ actor, current })
    }
  }

  private async describeActor(scope: DirectoryScope): Promise<MembershipActor> {
    const [person] = await this.dependencies.directory.findPeople([scope.profileId])
    return { scope, name: person?.name ?? "Gestor da conta" }
  }
}
