/**
 * Filtros da lixeira, guardados na URL. Os nomes dos parâmetros são os mesmos da API
 * (`GET /api/v1/leads/deleted`), então a query da tela vai direto para o serviço.
 */

export const DELETED_LEAD_PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const
export type DeletedLeadPageSize = (typeof DELETED_LEAD_PAGE_SIZE_OPTIONS)[number]

export const DELETED_LEAD_SORT_VALUES = ["deletedAt", "purgeAfter"] as const
export type DeletedLeadSort = (typeof DELETED_LEAD_SORT_VALUES)[number]

export const DELETED_LEAD_DIR_VALUES = ["asc", "desc"] as const
export type DeletedLeadDir = (typeof DELETED_LEAD_DIR_VALUES)[number]

/** Prazo para expirar: "expira hoje", "em até 7 dias" e "em até 15 dias". Sem valor = todos. */
export const DELETED_LEAD_EXPIRY_OPTIONS = [0, 7, 15] as const
export type DeletedLeadExpiryOption = (typeof DELETED_LEAD_EXPIRY_OPTIONS)[number]

/** Mesma lista de origens que a API aceita. */
export const DELETED_LEAD_SOURCE_VALUES = [
  "app",
  "mcp",
  "backoffice",
  "automation",
  "webhook",
  "public_form",
  "import",
  "radar",
  "whatsapp",
  "bot",
  "cron",
  "script",
] as const

export type DeletedLeadsFilters = {
  page: number
  pageSize: DeletedLeadPageSize
  sort: DeletedLeadSort
  dir: DeletedLeadDir
  q: string
  /** AAAA-MM-DD, dia de São Paulo. Vazio = sem limite. */
  from: string
  to: string
  deletedBy: string
  sdr: string
  closer: string
  status: string
  source: string
  expiresInDays: DeletedLeadExpiryOption | null
}

export const DEFAULT_DELETED_LEADS_FILTERS: DeletedLeadsFilters = {
  page: 1,
  pageSize: 25,
  sort: "deletedAt",
  dir: "desc",
  q: "",
  from: "",
  to: "",
  deletedBy: "",
  sdr: "",
  closer: "",
  status: "",
  source: "",
  expiresInDays: null,
}

const SEARCH_MAX_LENGTH = 120
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const POSITIVE_INTEGER_PATTERN = /^\d+$/

function readPositiveInteger(value: string | null, fallback: number): number {
  if (value === null || !POSITIVE_INTEGER_PATTERN.test(value)) return fallback
  const parsed = Number(value)
  return parsed >= 1 ? parsed : fallback
}

/** Só aceita dia que existe no calendário (2026-02-31 não existe). */
function readDay(value: string | null): string {
  if (value === null || !DAY_PATTERN.test(value)) return ""
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? "" : value
}

function readId(value: string | null): string {
  return value !== null && UUID_PATTERN.test(value) ? value : ""
}

function readOneOf<T extends string, F extends string>(
  value: string | null,
  allowed: readonly T[],
  fallback: F,
): T | F {
  return allowed.includes(value as T) ? (value as T) : fallback
}

function readExpiry(value: string | null): DeletedLeadExpiryOption | null {
  if (value === null || !POSITIVE_INTEGER_PATTERN.test(value)) return null
  const parsed = Number(value) as DeletedLeadExpiryOption
  return DELETED_LEAD_EXPIRY_OPTIONS.includes(parsed) ? parsed : null
}

/** Lê a URL. Valor inválido cai no padrão de cada campo; a tela nunca quebra por causa da URL. */
export function parseDeletedLeadsFilters(searchParams: URLSearchParams): DeletedLeadsFilters {
  const get = (key: string) => searchParams.get(key)
  const pageSizeValue = readPositiveInteger(get("pageSize"), DEFAULT_DELETED_LEADS_FILTERS.pageSize)

  return {
    page: readPositiveInteger(get("page"), DEFAULT_DELETED_LEADS_FILTERS.page),
    pageSize: (DELETED_LEAD_PAGE_SIZE_OPTIONS as readonly number[]).includes(pageSizeValue)
      ? (pageSizeValue as DeletedLeadPageSize)
      : DEFAULT_DELETED_LEADS_FILTERS.pageSize,
    sort: readOneOf(get("sort"), DELETED_LEAD_SORT_VALUES, DEFAULT_DELETED_LEADS_FILTERS.sort),
    dir: readOneOf(get("dir"), DELETED_LEAD_DIR_VALUES, DEFAULT_DELETED_LEADS_FILTERS.dir),
    q: (get("q") ?? "").trim().slice(0, SEARCH_MAX_LENGTH),
    from: readDay(get("from")),
    to: readDay(get("to")),
    deletedBy: readId(get("deletedBy")),
    sdr: readId(get("sdr")),
    closer: readId(get("closer")),
    status: (get("status") ?? "").trim().slice(0, 64),
    source: readOneOf(get("source"), DELETED_LEAD_SOURCE_VALUES, ""),
    expiresInDays: readExpiry(get("expiresInDays")),
  }
}

/** Só o que difere do padrão entra na URL: link limpo e sem parâmetro vazio. */
export function serializeDeletedLeadsFilters(filters: DeletedLeadsFilters): URLSearchParams {
  const params = new URLSearchParams()
  const defaults = DEFAULT_DELETED_LEADS_FILTERS

  if (filters.page !== defaults.page) params.set("page", String(filters.page))
  if (filters.pageSize !== defaults.pageSize) params.set("pageSize", String(filters.pageSize))
  if (filters.sort !== defaults.sort) params.set("sort", filters.sort)
  if (filters.dir !== defaults.dir) params.set("dir", filters.dir)

  const textValues: Array<[string, string]> = [
    ["q", filters.q],
    ["from", filters.from],
    ["to", filters.to],
    ["deletedBy", filters.deletedBy],
    ["sdr", filters.sdr],
    ["closer", filters.closer],
    ["status", filters.status],
    ["source", filters.source],
  ]
  for (const [key, value] of textValues) {
    if (value !== "") params.set(key, value)
  }
  if (filters.expiresInDays !== null) params.set("expiresInDays", String(filters.expiresInDays))
  return params
}

/** Mudar um filtro (ou o tamanho da página) volta para a primeira página. Mudar de página não mexe nos filtros. */
export function changeDeletedLeadsFilter<K extends keyof DeletedLeadsFilters>(
  filters: DeletedLeadsFilters,
  key: K,
  value: DeletedLeadsFilters[K],
): DeletedLeadsFilters {
  if (key === "page") return { ...filters, page: value as number }
  return { ...filters, [key]: value, page: 1 }
}

/**
 * Página que a tela deve mostrar depois de uma carga. Página acima da última (após excluir ou restaurar
 * o último item da página) volta para a última; sem nenhum lead, fica na primeira.
 */
export function resolvePageForTotal(input: { page: number; total: number; totalPages: number }): number {
  if (input.total === 0) return 1
  return Math.min(Math.max(1, input.page), Math.max(1, input.totalPages))
}

const FILTER_KEYS =["q", "from", "to", "deletedBy", "sdr", "closer", "status", "source"] as const

/** Quantos filtros estão aplicados (não conta página, tamanho ou ordenação). */
export function countActiveDeletedLeadsFilters(filters: DeletedLeadsFilters): number {
  const textCount = FILTER_KEYS.filter((key) => filters[key] !== "").length
  return textCount + (filters.expiresInDays !== null ? 1 : 0)
}
