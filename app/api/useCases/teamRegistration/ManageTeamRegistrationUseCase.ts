import type {
  ITeamRegistrationRepository,
  RegistrationRequestRecord,
} from "@/app/api/infra/data/repositories/teamRegistration/ITeamRegistrationRepository"
import type {
  DirectoryActor,
  DirectoryScope,
  ITeamDirectoryScopeService,
} from "@/app/api/services/teamDirectory/TeamDirectoryScopeService"
import { Output } from "@/lib/output"
import { directoryFailure, directorySuccess, type DirectoryResult } from "@/app/api/useCases/teamDirectory/directoryResult"
import type { ManageDirectoryUserUseCase } from "@/app/api/useCases/teamDirectory/ManageDirectoryUserUseCase"
import type { TeamAccessInput } from "@/lib/teams/team-access"
import type { DirectoryLink, UserCreationOutcome } from "@/lib/teams/team-directory"
import { registrationLinkExpiration, registrationLinkPath } from "@/lib/teams/team-registration"

const MESSAGES = {
  teamOutOfScope: "Você não gerencia os usuários deste time",
  linkNotFound: "Link não encontrado",
  requestNotFound: "Este pedido já foi decidido ou não existe mais",
} as const

export type ManageTeamRegistrationDependencies = {
  scope: ITeamDirectoryScopeService
  registration: ITeamRegistrationRepository
  users: Pick<ManageDirectoryUserUseCase, "create">
  generateToken: () => string
}

export class ManageTeamRegistrationUseCase {
  constructor(private readonly dependencies: ManageTeamRegistrationDependencies) {}

  async createLink(actor: DirectoryActor, teamId: string): Promise<DirectoryResult<DirectoryLink>> {
    const scope = await this.dependencies.scope.resolve(actor)
    if (!scope.userAdminTeamIds.has(teamId)) return directoryFailure(403, MESSAGES.teamOutOfScope)

    const link = await this.dependencies.registration.createLink({
      token: this.dependencies.generateToken(),
      accountId: scope.accountId,
      teamId,
      createdByProfileId: scope.profileId,
      expiresAt: registrationLinkExpiration(new Date()),
    })
    const created: DirectoryLink = {
      id: link.id,
      teamId: link.teamId,
      path: registrationLinkPath(link.token),
      receivedCount: link.receivedCount,
      expiresAt: link.expiresAt.toISOString(),
    }
    return directorySuccess(created, new Output(true, [], [], created))
  }

  async cancelLink(actor: DirectoryActor, linkId: string): Promise<DirectoryResult> {
    const { registration } = this.dependencies
    const scope = await this.dependencies.scope.resolve(actor)
    const teamId = await registration.findLinkTeamId(linkId, scope.accountId)
    if (!teamId || !scope.userAdminTeamIds.has(teamId)) return directoryFailure(404, MESSAGES.linkNotFound)
    await registration.cancelLink(linkId)
    return directorySuccess(null, new Output(true, ["Link cancelado."], [], null))
  }

  /** A decisão é gravada antes de criar o usuário: dois gestores ao mesmo tempo não criam nem cobram em dobro. */
  async approve(input: {
    actor: DirectoryActor
    requestId: string
    access: TeamAccessInput
  }): Promise<DirectoryResult<UserCreationOutcome>> {
    const { registration, users } = this.dependencies
    const scope = await this.dependencies.scope.resolve(input.actor)
    const request = await this.findReviewableRequest(scope, input.requestId)
    if (!request) return directoryFailure(404, MESSAGES.requestNotFound)
    if (!scope.userAdminTeamIds.has(input.access.teamId)) return directoryFailure(403, MESSAGES.teamOutOfScope)

    const claimed = await registration.reviewRequest({
      requestId: request.id,
      accountId: scope.accountId,
      decision: "approved",
      reviewerProfileId: scope.profileId,
    })
    if (!claimed) return directoryFailure(409, MESSAGES.requestNotFound)

    try {
      const result = await users.create({
        actor: input.actor,
        person: { name: request.fullName, email: request.email, phone: request.phone },
        access: input.access,
      })
      if (!result.output.isValid) await registration.reopenRequest(request.id)
      return result
    } catch (error) {
      await registration.reopenRequest(request.id)
      throw error
    }
  }

  async reject(actor: DirectoryActor, requestId: string): Promise<DirectoryResult> {
    const { registration } = this.dependencies
    const scope = await this.dependencies.scope.resolve(actor)
    const request = await this.findReviewableRequest(scope, requestId)
    if (!request) return directoryFailure(404, MESSAGES.requestNotFound)
    const rejected = await registration.reviewRequest({
      requestId,
      accountId: scope.accountId,
      decision: "rejected",
      reviewerProfileId: scope.profileId,
    })
    return rejected
      ? directorySuccess(null, new Output(true, ["Pedido retirado da lista."], [], null))
      : directoryFailure(409, MESSAGES.requestNotFound)
  }

  private async findReviewableRequest(
    scope: DirectoryScope,
    requestId: string
  ): Promise<RegistrationRequestRecord | null> {
    const request = await this.dependencies.registration.findPendingRequest(requestId, scope.accountId)
    return request && scope.userAdminTeamIds.has(request.teamId) ? request : null
  }
}
