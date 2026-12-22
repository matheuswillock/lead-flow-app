import type { ILeadDeletionRepository } from "@/app/api/infra/data/repositories/leadDeletion/ILeadDeletionRepository"
import { Output } from "@/lib/output"
import { toDeletedLeadAuditEntry } from "./deletedLeadView"

export const DELETED_LEAD_NOT_FOUND_MESSAGE = "Lead excluído não encontrado."

export type ListDeletedLeadAuditDependencies = {
  repository: Pick<ILeadDeletionRepository, "getAuditTrail">
}

/**
 * Trilha de um lead excluído, só do time pedido. Lead de outro time (ou inexistente) tem trilha
 * vazia, então responde "não encontrado" sem revelar que o id existe.
 */
export class ListDeletedLeadAuditUseCase {
  constructor(private readonly deps: ListDeletedLeadAuditDependencies) {}

  async execute(input: { leadId: string; teamId: string | null }): Promise<Output> {
    const trail = await this.deps.repository.getAuditTrail({ leadId: input.leadId, teamId: input.teamId })
    if (trail.length === 0) {
      return new Output(false, [], [DELETED_LEAD_NOT_FOUND_MESSAGE], { status: "not_found" })
    }
    return new Output(true, [], [], { items: trail.map(toDeletedLeadAuditEntry) })
  }
}
