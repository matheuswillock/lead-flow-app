import type {
  DeletedLeadKind,
  ILeadDeletionRepository,
  RestoreResult,
} from "@/app/api/infra/data/repositories/leadDeletion/ILeadDeletionRepository"
import { Output } from "@/lib/output"
import { LeadRestoreTeamDeletedError } from "@/lib/leads/lead-restore-errors"

export const GOOGLE_MEETING_RESCHEDULE_MESSAGE =
  "Este lead tinha reunião no Google Calendar. Refaça o agendamento: o evento foi cancelado na exclusão."
export const TEAM_DELETED_RESTORE_MESSAGE =
  "O time deste lead foi excluído. Restaure o time antes de restaurar o lead."
export const MERGED_RESTORE_MESSAGE = "Lead mesclado não pode ser restaurado: a mesclagem é definitiva."

const CONFLICT_FIELD_LABEL = { email: "e-mail", cnpj: "CNPJ" } as const

/** Lead aberto que impede a restauração: só código e nome, e só quando é do mesmo time. */
export type RestoreConflictLead = { leadCode: string; name: string }

/** Leitura mínima de um lead ativo, para citar o conflito. */
export interface LeadSummaryPort {
  findLeadSummary(leadId: string): Promise<{ teamId: string | null; leadCode: string; name: string } | null>
}

/** Se o lead tinha evento no Google Calendar (cancelado na exclusão). */
export interface GoogleMeetingPort {
  leadHasGoogleMeeting(leadId: string): Promise<boolean>
}

export type RestoreDeletedLeadDependencies = {
  repository: Pick<ILeadDeletionRepository, "restore">
  leads: LeadSummaryPort
  googleMeetings: GoogleMeetingPort
}

export type RestoreTarget = {
  leadId: string
  kind: DeletedLeadKind
  /** Obrigatório para lead de estúdio; ignorado para backoffice. */
  teamId: string | null
  actorProfileId: string
  source: "app" | "backoffice"
}

/**
 * Tira um lead da lixeira. Resultados: restaurado (200), não encontrado (404), mesclado ou conflito
 * (409) e time excluído (409). O `status` no result é o que a rota traduz para HTTP.
 */
export class RestoreDeletedLeadUseCase {
  constructor(private readonly deps: RestoreDeletedLeadDependencies) {}

  async execute(target: RestoreTarget): Promise<Output> {
    const teamId = target.kind === "studio" ? target.teamId : null
    let outcome: RestoreResult
    try {
      outcome = await this.deps.repository.restore({
        leadId: target.leadId,
        teamId,
        actorProfileId: target.actorProfileId,
        source: target.source,
      })
    } catch (error) {
      if (error instanceof LeadRestoreTeamDeletedError) {
        return new Output(false, [], [TEAM_DELETED_RESTORE_MESSAGE], { status: "team_deleted" })
      }
      throw error
    }

    switch (outcome.status) {
      case "restored":
        return this.restoredOutput(target)
      case "not_found":
        return new Output(false, [], ["Lead excluído não encontrado."], { status: "not_found" })
      case "merged":
        return new Output(false, [], [MERGED_RESTORE_MESSAGE], { status: "merged" })
      case "conflict":
        return this.conflictOutput(outcome, teamId)
    }
  }

  /**
   * A restauração já está commitada quando a consulta ao Google roda. Se ela falhar, o lead continua
   * restaurado: só o aviso de reagendamento deixa de sair. Log com id e nome do erro, nunca a mensagem.
   */
  private async restoredOutput(target: RestoreTarget): Promise<Output> {
    const needsReschedule = target.kind === "studio" && (await this.hasGoogleMeetingSafely(target.leadId))
    const messages = ["Lead restaurado com sucesso."]
    if (needsReschedule) messages.push(GOOGLE_MEETING_RESCHEDULE_MESSAGE)
    return new Output(true, messages, [], {
      status: "restored",
      googleMeetingNeedsRescheduling: needsReschedule,
    })
  }

  private async hasGoogleMeetingSafely(leadId: string): Promise<boolean> {
    try {
      return await this.deps.googleMeetings.leadHasGoogleMeeting(leadId)
    } catch (error) {
      console.error("[RestoreDeletedLeadUseCase] falha ao verificar reunião no Google após restaurar", {
        leadId,
        error: error instanceof Error ? error.name : "desconhecido",
      })
      return false
    }
  }

  private async conflictOutput(
    outcome: Extract<RestoreResult, { status: "conflict" }>,
    teamId: string | null,
  ): Promise<Output> {
    const summary = outcome.conflictingLeadId
      ? await this.deps.leads.findLeadSummary(outcome.conflictingLeadId)
      : null
    const conflictingLead: RestoreConflictLead | null =
      summary && teamId !== null && summary.teamId === teamId
        ? { leadCode: summary.leadCode, name: summary.name }
        : null

    const field = CONFLICT_FIELD_LABEL[outcome.field]
    const detail = conflictingLead ? ` (${conflictingLead.leadCode} - ${conflictingLead.name})` : ""
    return new Output(
      false,
      [],
      [`Não é possível restaurar: já existe um lead aberto com o mesmo ${field}${detail}.`],
      { status: "conflict", field: outcome.field, conflictingLead },
    )
  }
}

export type RestoreBatchItem = { leadId: string; kind: DeletedLeadKind; teamId: string | null }

export type RestoreBatchResult = {
  leadId: string
  kind: DeletedLeadKind
  status: string
  restored: boolean
  message: string | null
}

/**
 * Restauração em lote (backoffice). Cada lead é tratado por conta própria: uma falha não interrompe
 * os demais, e o resultado diz o que aconteceu com cada um.
 */
export class RestoreDeletedLeadsBatchUseCase {
  constructor(private readonly restoreOne: RestoreDeletedLeadUseCase) {}

  async execute(input: { items: RestoreBatchItem[]; actorProfileId: string }): Promise<Output> {
    const results: RestoreBatchResult[] = []
    for (const item of input.items) {
      results.push(await this.restoreItem(item, input.actorProfileId))
    }
    const restored = results.filter((result) => result.restored).length
    return new Output(true, [], [], {
      results,
      restored,
      failed: results.length - restored,
    })
  }

  private async restoreItem(item: RestoreBatchItem, actorProfileId: string): Promise<RestoreBatchResult> {
    try {
      const output = await this.restoreOne.execute({
        leadId: item.leadId,
        kind: item.kind,
        teamId: item.teamId,
        actorProfileId,
        source: "backoffice",
      })
      return {
        leadId: item.leadId,
        kind: item.kind,
        status: String(output.result?.status ?? "error"),
        restored: output.isValid,
        message: output.errorMessages[0] ?? output.successMessages[0] ?? null,
      }
    } catch (error) {
      console.error("[RestoreDeletedLeadsBatchUseCase] falha ao restaurar um lead", {
        leadId: item.leadId,
        kind: item.kind,
        error: error instanceof Error ? error.name : "desconhecido",
      })
      return {
        leadId: item.leadId,
        kind: item.kind,
        status: "error",
        restored: false,
        message: "Erro interno ao restaurar o lead.",
      }
    }
  }
}
