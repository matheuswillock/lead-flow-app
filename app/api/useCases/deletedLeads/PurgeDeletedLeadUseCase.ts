import type { ILeadDeletionRepository } from "@/app/api/infra/data/repositories/leadDeletion/ILeadDeletionRepository"
import {
  LEAD_DELETION_BURST_LIMIT,
  LEAD_DELETION_WINDOW_MS,
} from "@/lib/leads/lead-deletion-policy"
import { Output } from "@/lib/output"
import { DELETED_LEAD_NOT_FOUND_MESSAGE } from "./ListDeletedLeadAuditUseCase"

export const PURGE_CODE_MISMATCH_MESSAGE = "O código informado não confere com o código do lead."
export const PURGED_MESSAGE = "Lead excluído definitivamente."

export type PurgeFollowUpInput = { leadId: string }

export type PurgeDeletedLeadDependencies = {
  repository: Pick<ILeadDeletionRepository, "purgeNow">
  /** Trabalho que sobra depois da purga: limpeza dos arquivos do lead. O alerta sai pela rota (handleLeadDeletionOutcome). */
  followUp: (input: PurgeFollowUpInput) => Promise<void>
  now?: () => Date
}

/** Agenda uma tarefa para depois da resposta HTTP (a rota passa `after` do Next). */
export type AfterResponse = (task: () => Promise<void>) => void

/**
 * Purga definitiva de um lead da lixeira, um por vez. Conta para a trava de exclusão como qualquer
 * exclusão; código errado não conta. Sucesso agenda o trabalho de sobra via `afterResponse`.
 */
export class PurgeDeletedLeadUseCase {
  constructor(private readonly deps: PurgeDeletedLeadDependencies) {}

  async execute(
    input: { leadId: string; teamId: string; actorProfileId: string; confirmLeadCode: string },
    options: { afterResponse: AfterResponse },
  ): Promise<Output> {
    const outcome = await this.deps.repository.purgeNow({
      leadId: input.leadId,
      teamId: input.teamId,
      actorProfileId: input.actorProfileId,
      confirmLeadCode: input.confirmLeadCode,
      now: this.deps.now?.() ?? new Date(),
    })

    switch (outcome.status) {
      case "purged": {
        const followUpInput = { leadId: input.leadId }
        options.afterResponse(() => this.deps.followUp(followUpInput))
        // `series` segue o formato do DELETE: a rota passa o result a handleLeadDeletionOutcome (alerta da 3ª série).
        return new Output(true, [PURGED_MESSAGE], [], { status: "purged", series: outcome.series })
      }
      case "paused":
        return new Output(false, [], [pausedDeletionMessage(outcome.pausedUntil)], {
          status: "paused",
          pausedUntil: outcome.pausedUntil,
          retryAfterSeconds: outcome.retryAfterSeconds,
        })
      case "not_found":
        return new Output(false, [], [DELETED_LEAD_NOT_FOUND_MESSAGE], { status: "not_found" })
      case "code_mismatch":
        return new Output(false, [], [PURGE_CODE_MISMATCH_MESSAGE], { status: "code_mismatch" })
    }
  }
}

/** Mesma frase da exclusão comum (LeadUseCase.deleteLead): o horário sai em America/Sao_Paulo. */
export function pausedDeletionMessage(pausedUntil: Date): string {
  const until = new Intl.DateTimeFormat("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).format(pausedUntil)
  const windowMinutes = LEAD_DELETION_WINDOW_MS / 60_000
  return `Exclusão de leads pausada até ${until}: o time excluiu ${LEAD_DELETION_BURST_LIMIT} leads em ${windowMinutes} minutos.`
}
