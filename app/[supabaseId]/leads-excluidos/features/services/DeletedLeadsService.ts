import { API_CLIENT_BASE } from "@/lib/route-map"
import type { DeletedLeadAuditEntry } from "@/components/deleted-leads/deletedLeadTypes"
import { serializeDeletedLeadsFilters, type DeletedLeadsFilters } from "@/components/deleted-leads/deletedLeadUrlFilters"
import type { DeletedLeadCard } from "@/lib/leads/deleted-lead-card"
import type { DeletedLeadsPage, RestoreLeadOutcome } from "../context/DeletedLeadsTypes"
import type { IDeletedLeadsService } from "./IDeletedLeadsService"
import { buildDeletedLeadsApiError } from "@/components/deleted-leads/deletedLeadsApiErrors"

const LIST_FALLBACK = "Não foi possível carregar os leads excluídos."
const AUDIT_FALLBACK = "Não foi possível carregar o histórico deste lead."
const CARD_FALLBACK = "Não foi possível carregar este lead."
const RESTORE_FALLBACK = "Não foi possível restaurar este lead."
const PURGE_FALLBACK = "Não foi possível excluir este lead definitivamente."

type OutputEnvelope<T> = { isValid: boolean; errorMessages?: string[]; result: T | null }

function teamHeaders(supabaseId: string, teamId: string): Record<string, string> {
  return { "x-supabase-user-id": supabaseId, "x-team-id": teamId }
}

/** Lê o Output da API. Resposta sem `isValid` verdadeiro vira erro com a mensagem da própria API. */
async function readOutput<T>(response: Response, fallback: string): Promise<T> {
  const body: unknown = await response.json().catch(() => null)
  const output = body as OutputEnvelope<T> | null
  if (!response.ok || !output?.isValid || output.result === null) {
    throw buildDeletedLeadsApiError({
      status: response.status,
      body,
      retryAfter: response.headers.get("Retry-After"),
      fallback,
    })
  }
  return output.result
}

class DeletedLeadsService implements IDeletedLeadsService {
  async list(supabaseId: string, teamId: string, filters: DeletedLeadsFilters): Promise<DeletedLeadsPage> {
    const query = serializeDeletedLeadsFilters(filters).toString()
    const response = await fetch(`${API_CLIENT_BASE}/leads/deleted${query ? `?${query}` : ""}`, {
      headers: teamHeaders(supabaseId, teamId),
      cache: "no-store",
    })
    return readOutput<DeletedLeadsPage>(response, LIST_FALLBACK)
  }

  async listAudit(supabaseId: string, teamId: string, leadId: string): Promise<DeletedLeadAuditEntry[]> {
    const response = await fetch(`${API_CLIENT_BASE}/leads/deleted/${leadId}/audit`, {
      headers: teamHeaders(supabaseId, teamId),
      cache: "no-store",
    })
    const result = await readOutput<{ items: DeletedLeadAuditEntry[] }>(response, AUDIT_FALLBACK)
    return result.items
  }

  async getCard(supabaseId: string, teamId: string, leadId: string): Promise<DeletedLeadCard> {
    const response = await fetch(`${API_CLIENT_BASE}/leads/deleted/${leadId}/details`, {
      headers: teamHeaders(supabaseId, teamId),
      cache: "no-store",
    })
    return readOutput<DeletedLeadCard>(response, CARD_FALLBACK)
  }

  async restore(supabaseId: string, teamId: string, leadId: string): Promise<RestoreLeadOutcome> {
    const response = await fetch(`${API_CLIENT_BASE}/leads/deleted/${leadId}/restore`, {
      method: "POST",
      headers: teamHeaders(supabaseId, teamId),
    })
    return readOutput<RestoreLeadOutcome>(response, RESTORE_FALLBACK)
  }

  async purge(supabaseId: string, teamId: string, leadId: string, confirmLeadCode: string): Promise<void> {
    const response = await fetch(`${API_CLIENT_BASE}/leads/deleted/${leadId}/purge`, {
      method: "POST",
      headers: { ...teamHeaders(supabaseId, teamId), "Content-Type": "application/json" },
      body: JSON.stringify({ confirmLeadCode }),
    })
    await readOutput<unknown>(response, PURGE_FALLBACK)
  }
}

export const deletedLeadsService: IDeletedLeadsService = new DeletedLeadsService()
