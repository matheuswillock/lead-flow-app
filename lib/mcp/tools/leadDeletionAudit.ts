import type { AuditLogEntry } from "@/app/api/infra/data/repositories/audit/IAuditLogRepository"

type LeadToDelete = {
  id: string
  leadCode?: string | null
  name?: string | null
  status?: string | null
  teamId?: string | null
}

/** Descrição exibida ao agente na tool studio_delete_lead (mesmas regras de lixeira e pausa do app). */
export const STUDIO_DELETE_LEAD_TOOL_DESCRIPTION =
  "Exclui um lead do time autorizado: ele vai para a lixeira e pode ser restaurado por 30 dias, depois é apagado definitivamente. " +
  "O agendamento continua no lead e o evento no Google Calendar é cancelado quando possível. " +
  "Exige autorização explícita do usuário: mostre nome e código do lead (studio_get_lead), peça a confirmação e só então chame com confirmLeadCode igual ao código. " +
  "A exclusão é registrada na auditoria (quem, quando, lead e motivo). Operadores só excluem leads criados por eles. " +
  "Limite: 5 exclusões em 5 minutos. Ao atingi-lo, novas exclusões ficam pausadas por 15 minutos, e a resposta informa até quando."

/** O agente só sabe o código do lead depois de lê-lo e mostrá-lo ao usuário: é a confirmação explícita. */
export function getLeadDeletionConfirmationError(lead: LeadToDelete, confirmLeadCode: string): string | null {
  const expected = lead.leadCode?.trim().toUpperCase()
  if (!expected || confirmLeadCode.trim().toUpperCase() !== expected) {
    return (
      "Confirmação inválida. A exclusão leva o lead para a lixeira por 30 dias: mostre ao usuário o nome e o código do lead " +
      "(consulte com studio_get_lead), peça autorização explícita e repita a chamada com confirmLeadCode igual ao código do lead."
    )
  }
  return null
}

type LeadDeletionAuditInput = {
  lead: LeadToDelete
  actorProfileId: string
  outcome: "authorized" | "failed"
  teamId: string
  grantId: string
  clientId: string
  reason?: string
  error?: string
}

/** Snapshot mínimo (sem e-mail/telefone) para a trilha de auditoria sobreviver à exclusão do lead. */
export function buildLeadDeletionAuditEntry(input: LeadDeletionAuditInput): AuditLogEntry {
  const { lead } = input
  return {
    entityType: "LEAD",
    entityId: lead.id,
    action: "DELETE",
    actorProfileId: input.actorProfileId,
    before: {
      id: lead.id,
      leadCode: lead.leadCode ?? null,
      name: lead.name ?? null,
      status: lead.status ?? null,
      teamId: lead.teamId ?? null,
    },
    after: null,
    metadata: {
      source: "mcp",
      tool: "studio_delete_lead",
      outcome: input.outcome,
      teamId: input.teamId,
      grantId: input.grantId,
      clientId: input.clientId,
      confirmedLeadCode: lead.leadCode ?? null,
      reason: input.reason ?? null,
      error: input.error ?? null,
    },
  }
}
