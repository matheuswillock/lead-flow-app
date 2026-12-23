import type { ILeadDeletionRepository } from "@/app/api/infra/data/repositories/leadDeletion/ILeadDeletionRepository"
import { Output } from "@/lib/output"
import { toDeletedLeadHistoryEntries } from "./deletedLeadHistoryView"
import { auditReferenceIds } from "./deletedLeadView"

export const DELETED_LEAD_NOT_FOUND_MESSAGE = "Lead excluído não encontrado."

export type ListDeletedLeadAuditDependencies = {
  repository: Pick<ILeadDeletionRepository, "getAuditTrail" | "getHistory" | "findReferenceNames">
}

/**
 * Histórico de um lead excluído, só do time pedido: a trilha de auditoria somada às atividades, ao
 * agendamento e à criação do lead. Lead de outro time (ou inexistente) não tem nenhum dos dois, então
 * responde "não encontrado" sem revelar que o id existe.
 */
export class ListDeletedLeadAuditUseCase {
  constructor(private readonly deps: ListDeletedLeadAuditDependencies) {}

  async execute(input: { leadId: string; teamId: string | null }): Promise<Output> {
    const scope = { leadId: input.leadId, teamId: input.teamId }
    const [trail, history] = await Promise.all([
      this.deps.repository.getAuditTrail(scope),
      this.deps.repository.getHistory(scope),
    ])
    if (trail.length === 0 && !history) {
      return new Output(false, [], [DELETED_LEAD_NOT_FOUND_MESSAGE], { status: "not_found" })
    }
    const names = await this.deps.repository.findReferenceNames(auditReferenceIds(trail))
    return new Output(true, [], [], { items: toDeletedLeadHistoryEntries(trail, history, names) })
  }
}
