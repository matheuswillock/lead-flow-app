import { API_CLIENT_BASE } from "@/lib/route-map"
import type {
  BackofficeEmailDispatchFilters,
  BackofficeEmailDispatchListResponse,
  BackofficeEmailDispatchPreview,
  BackofficeEmailDispatchSource,
} from "./types"

interface OutputPayload<T> {
  isValid: boolean
  errorMessages?: string[]
  result: T | null
}

function buildSearchParams(
  filters: BackofficeEmailDispatchFilters,
  page: number,
  pageSize: number
): URLSearchParams {
  const search = new URLSearchParams({
    page: String(page),
    pageSize: String(pageSize),
  })

  if (filters.query.trim()) search.set("q", filters.query.trim())
  if (filters.memberProfileId) search.set("memberProfileId", filters.memberProfileId)
  if (filters.dateFrom) search.set("dateFrom", filters.dateFrom)
  if (filters.dateTo) search.set("dateTo", filters.dateTo)
  filters.statuses.forEach((status) => search.append("status", status))
  filters.providers.forEach((provider) => search.append("provider", provider))
  filters.categories.forEach((category) => search.append("category", category))

  return search
}

async function fetchJson<T>(url: string, fallbackError: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" })
  const data = (await response.json()) as OutputPayload<T>

  if (!response.ok || !data.isValid || !data.result) {
    throw new Error(data.errorMessages?.[0] || fallbackError)
  }

  return data.result
}

export async function fetchUserEmailDispatches(
  profileId: string,
  params: { filters: BackofficeEmailDispatchFilters; page: number; pageSize: number }
): Promise<BackofficeEmailDispatchListResponse> {
  const search = buildSearchParams(params.filters, params.page, params.pageSize)
  return fetchJson<BackofficeEmailDispatchListResponse>(
    `${API_CLIENT_BASE}/backoffice/clients/all-users/${profileId}/email-dispatches?${search.toString()}`,
    "Erro ao carregar e-mails disparados do usuário"
  )
}

export async function fetchClientEmailDispatches(
  masterId: string,
  params: { filters: BackofficeEmailDispatchFilters; page: number; pageSize: number }
): Promise<BackofficeEmailDispatchListResponse> {
  const search = buildSearchParams(params.filters, params.page, params.pageSize)
  return fetchJson<BackofficeEmailDispatchListResponse>(
    `${API_CLIENT_BASE}/backoffice/clients/${masterId}/email-dispatches?${search.toString()}`,
    "Erro ao carregar e-mails enviados do cliente"
  )
}

export async function fetchEmailDispatchPreview(
  source: BackofficeEmailDispatchSource,
  id: string
): Promise<BackofficeEmailDispatchPreview> {
  return fetchJson<BackofficeEmailDispatchPreview>(
    `${API_CLIENT_BASE}/backoffice/email-dispatches/${source}/${id}/preview`,
    "Erro ao carregar conteúdo do e-mail"
  )
}
