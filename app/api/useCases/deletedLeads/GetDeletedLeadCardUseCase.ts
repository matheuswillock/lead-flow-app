import type { ILeadDeletionRepository } from "@/app/api/infra/data/repositories/leadDeletion/ILeadDeletionRepository"
import { Output } from "@/lib/output"
import { DELETED_LEAD_NOT_FOUND_MESSAGE } from "./ListDeletedLeadAuditUseCase"

export type GetDeletedLeadCardDependencies = { repository: Pick<ILeadDeletionRepository, "getCard"> }

/** Card completo de um lead na lixeira, só para leitura. Lead de outro time ou ativo responde "não encontrado". */
export class GetDeletedLeadCardUseCase {
  constructor(private readonly deps: GetDeletedLeadCardDependencies) {}

  async execute(input: { leadId: string; teamId: string | null }): Promise<Output> {
    const card = await this.deps.repository.getCard(input)
    if (!card) return new Output(false, [], [DELETED_LEAD_NOT_FOUND_MESSAGE], { status: "not_found" })
    return new Output(true, [], [], card)
  }
}
