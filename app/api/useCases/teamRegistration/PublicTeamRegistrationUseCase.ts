import type {
  ITeamRegistrationRepository,
  PublicRegistrationLinkRecord,
} from "@/app/api/infra/data/repositories/teamRegistration/ITeamRegistrationRepository"
import { Output } from "@/lib/output"
import { directoryFailure, directorySuccess, type DirectoryResult } from "@/app/api/useCases/teamDirectory/directoryResult"
import {
  isRegistrationLinkActive,
  MAX_PENDING_REQUESTS_PER_LINK,
  type PersonData,
} from "@/lib/teams/team-registration"

export const INACTIVE_LINK_MESSAGE = "Este link não está mais ativo"

type PublicRepository = Pick<
  ITeamRegistrationRepository,
  "findPublicLink" | "countPendingRequests" | "createRequest"
>

/**
 * Lado do funcionário. Preencher o link não cria acesso nem cobrança, e a resposta nunca diz se o
 * e-mail já tem cadastro: quem sabe disso é o gestor, na tela de pendências.
 */
export class PublicTeamRegistrationUseCase {
  constructor(private readonly registration: PublicRepository) {}

  async getLink(token: string): Promise<DirectoryResult<{ accountName: string }>> {
    const link = await this.findActiveLink(token)
    if (!link) return directoryFailure(404, INACTIVE_LINK_MESSAGE)
    const result = { accountName: link.accountName }
    return directorySuccess(result, new Output(true, [], [], result))
  }

  async submit(token: string, person: PersonData): Promise<DirectoryResult> {
    const link = await this.findActiveLink(token)
    if (!link) return directoryFailure(404, INACTIVE_LINK_MESSAGE)

    const pendingCount = await this.registration.countPendingRequests(link.id)
    if (pendingCount >= MAX_PENDING_REQUESTS_PER_LINK) {
      return directoryFailure(429, "Este link já recebeu muitos cadastros. Fale com quem enviou o link para você.")
    }
    await this.registration.createRequest({
      linkId: link.id,
      accountId: link.accountId,
      teamId: link.teamId,
      fullName: person.name,
      email: person.email,
      phone: person.phone,
    })
    return directorySuccess(null, new Output(true, ["Cadastro enviado"], [], null))
  }

  private async findActiveLink(token: string): Promise<PublicRegistrationLinkRecord | null> {
    const link = await this.registration.findPublicLink(token)
    return link && isRegistrationLinkActive(link, new Date()) ? link : null
  }
}
