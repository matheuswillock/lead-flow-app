import type { Output } from "@/lib/output"
import { API_CLIENT_BASE } from "@/lib/route-map"
import type {
  BackofficeProposalItem,
  BackofficeProposalLeadOption,
  BackofficeProposalProductOption,
  BackofficeProposalStatusKey,
  CreateBackofficeProposalPayload,
} from "../context/BackofficeProposalsTypes"
import type { IBackofficeProposalsService } from "./IBackofficeProposalsService"

async function parseOutput<T>(response: Response): Promise<T> {
  const data = (await response.json()) as Output
  if (!response.ok || !data.isValid) {
    const message =
      data.errorMessages?.[0] || data.successMessages?.[0] || "Erro ao processar solicitação"
    throw new Error(message)
  }
  return data.result as T
}

export class BackofficeProposalsService implements IBackofficeProposalsService {
  async listProposals(filters?: {
    leadId?: string
    status?: BackofficeProposalStatusKey
    search?: string
  }): Promise<BackofficeProposalItem[]> {
    const params = new URLSearchParams()
    if (filters?.leadId) params.set("leadId", filters.leadId)
    if (filters?.status) params.set("status", filters.status)
    if (filters?.search?.trim()) params.set("search", filters.search.trim())

    const qs = params.toString()
    const response = await fetch(`${API_CLIENT_BASE}/backoffice/proposals${qs ? `?${qs}` : ""}`, {
      cache: "no-store",
    })
    const result = await parseOutput<{ proposals?: BackofficeProposalItem[] }>(response)
    return result?.proposals ?? []
  }

  async listLeads(): Promise<BackofficeProposalLeadOption[]> {
    const response = await fetch(`${API_CLIENT_BASE}/backoffice/leads`, { cache: "no-store" })
    const result = await parseOutput<{ leads?: BackofficeProposalLeadOption[] }>(response)
    return result?.leads ?? []
  }

  async listProducts(): Promise<BackofficeProposalProductOption[]> {
    const response = await fetch(`${API_CLIENT_BASE}/backoffice/pricing`, { cache: "no-store" })
    const result = await parseOutput<BackofficeProposalProductOption[]>(response)
    return Array.isArray(result) ? result.filter((item) => item.isActive) : []
  }

  async createProposal(payload: CreateBackofficeProposalPayload): Promise<BackofficeProposalItem> {
    const response = await fetch(`${API_CLIENT_BASE}/backoffice/proposals`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
    const result = await parseOutput<{ proposal: BackofficeProposalItem }>(response)
    return result.proposal
  }

  async markSent(proposalId: string): Promise<BackofficeProposalItem> {
    const response = await fetch(`${API_CLIENT_BASE}/backoffice/proposals/${proposalId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "mark_sent" }),
    })
    const result = await parseOutput<{ proposal: BackofficeProposalItem }>(response)
    return result.proposal
  }

  async revokeProposal(proposalId: string): Promise<BackofficeProposalItem> {
    const response = await fetch(`${API_CLIENT_BASE}/backoffice/proposals/${proposalId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "revoke" }),
    })
    const result = await parseOutput<{ proposal: BackofficeProposalItem }>(response)
    return result.proposal
  }
}

export const backofficeProposalsService = new BackofficeProposalsService()
