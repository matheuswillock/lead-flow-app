import { API_CLIENT_BASE } from "@/lib/route-map"
import { restoreRequestBody, type BatchRestoreItem, type BatchRestoreResult } from "@/components/deleted-leads/deletedLeadBatch"
import { buildDeletedLeadsApiError } from "@/components/deleted-leads/deletedLeadsApiErrors"
import { serializeDeletedLeadsFilters, type DeletedLeadsFilters } from "@/components/deleted-leads/deletedLeadUrlFilters"
import type {
  DeletedLeadAuditEntry,
  DeletedLeadItem,
  DeletedLeadsPage,
  RestoreLeadOutcome,
} from "@/components/deleted-leads/deletedLeadTypes"
import type { DeletedLeadCard } from "@/lib/leads/deleted-lead-card"
import type { BackofficeDeletedLeadsScope } from "../context/BackofficeDeletedLeadsTypes"
import type { IBackofficeDeletedLeadsService } from "./IBackofficeDeletedLeadsService"

const BASE = `${API_CLIENT_BASE}/backoffice`
const LIST_FALLBACK = "Não foi possível carregar os leads excluídos."
const AUDIT_FALLBACK = "Não foi possível carregar o histórico deste lead."
const CARD_FALLBACK = "Não foi possível carregar este lead."
const RESTORE_FALLBACK = "Não foi possível restaurar este lead."
const BATCH_FALLBACK = "Não foi possível restaurar os leads selecionados."
const TEAM_FALLBACK = "Não foi possível restaurar este time."

type OutputEnvelope<T> = { isValid: boolean; errorMessages?: string[]; result: T | null }

/** Lê o Output da API. Sem `isValid` verdadeiro vira erro com a mensagem da própria API. */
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

function postJson(body: unknown): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }
}

/** Escopo vira parâmetro: cliente (masterId) ou o próprio backoffice (kind=backoffice). */
function listQuery(scope: BackofficeDeletedLeadsScope, filters: DeletedLeadsFilters): string {
  const params = serializeDeletedLeadsFilters(filters)
  if (scope.kind === "client") params.set("masterId", scope.masterId)
  else params.set("kind", "backoffice")
  return params.toString()
}

class BackofficeDeletedLeadsService implements IBackofficeDeletedLeadsService {
  async list(scope: BackofficeDeletedLeadsScope, filters: DeletedLeadsFilters): Promise<DeletedLeadsPage> {
    const response = await fetch(`${BASE}/deleted-leads?${listQuery(scope, filters)}`, {
      cache: "no-store",
    })
    return readOutput<DeletedLeadsPage>(response, LIST_FALLBACK)
  }

  async listAudit(leadId: string): Promise<DeletedLeadAuditEntry[]> {
    const response = await fetch(`${BASE}/deleted-leads/${leadId}/audit`, { cache: "no-store" })
    const result = await readOutput<{ items: DeletedLeadAuditEntry[] }>(response, AUDIT_FALLBACK)
    return result.items
  }

  async getCard(leadId: string): Promise<DeletedLeadCard> {
    const response = await fetch(`${BASE}/deleted-leads/${leadId}/details`, { cache: "no-store" })
    return readOutput<DeletedLeadCard>(response, CARD_FALLBACK)
  }

  async restore(item: DeletedLeadItem): Promise<RestoreLeadOutcome> {
    const body = restoreRequestBody(item)
    if (!body) throw new Error("Este lead não tem time para restaurar.")
    const response = await fetch(`${BASE}/deleted-leads/${item.id}/restore`, postJson(body))
    return readOutput<RestoreLeadOutcome>(response, RESTORE_FALLBACK)
  }

  async restoreBatch(items: BatchRestoreItem[]): Promise<BatchRestoreResult[]> {
    const response = await fetch(`${BASE}/deleted-leads/restore`, postJson({ items }))
    const result = await readOutput<{ results: Array<{ leadId: string; restored: boolean; message: string | null }> }>(
      response,
      BATCH_FALLBACK,
    )
    return result.results.map((entry) => ({ leadId: entry.leadId, restored: entry.restored, message: entry.message }))
  }

  async restoreTeam(teamId: string): Promise<void> {
    const response = await fetch(`${BASE}/deleted-teams/${teamId}/restore`, { method: "POST" })
    await readOutput<unknown>(response, TEAM_FALLBACK)
  }
}

export const backofficeDeletedLeadsService: IBackofficeDeletedLeadsService = new BackofficeDeletedLeadsService()
