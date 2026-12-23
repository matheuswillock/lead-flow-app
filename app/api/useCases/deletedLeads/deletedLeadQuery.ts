import { z } from "zod"
import type {
  DeletedLeadKind,
  DeletedLeadListQuery,
  DeletedLeadListScope,
  DeletedLeadPageSize,
} from "@/app/api/infra/data/repositories/leadDeletion/ILeadDeletionRepository"
import type { LeadAuditSource } from "@/lib/leads/lead-audit-context"

export const DELETED_LEAD_PAGE_SIZES: readonly DeletedLeadPageSize[] = [10, 25, 50, 100]
export const DEFAULT_DELETED_LEAD_PAGE_SIZE: DeletedLeadPageSize = 25

export const LEAD_AUDIT_SOURCE_VALUES = [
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
] as const satisfies readonly LeadAuditSource[]

/** Escopo do backoffice: só leads de estúdio, só do backoffice, ou ambos. */
export const BACKOFFICE_LEAD_KIND_VALUES = ["studio", "backoffice", "all"] as const
export type BackofficeLeadKindParam = (typeof BACKOFFICE_LEAD_KIND_VALUES)[number]

const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const DAY_ERROR = "Data inválida: use o formato AAAA-MM-DD."
const PAGE_SIZE_ERROR = "Tamanho de página inválido: use 10, 25, 50 ou 100."
const DIGITS_PATTERN = /^\d+$/

const dayParam = z
  .string()
  .regex(DAY_PATTERN, DAY_ERROR)
  .refine(isRealDay, DAY_ERROR)

const positiveIntegerParam = z.string().regex(DIGITS_PATTERN, "Página inválida.").transform(Number).pipe(
  z.number().int().min(1, "Página inválida."),
)

const pageSizeParam = z
  .string()
  .regex(DIGITS_PATTERN, PAGE_SIZE_ERROR)
  .transform(Number)
  .refine((size) => DELETED_LEAD_PAGE_SIZES.includes(size as DeletedLeadPageSize), PAGE_SIZE_ERROR)

const expiresInDaysParam = z
  .string()
  .regex(DIGITS_PATTERN, "Prazo de expiração inválido.")
  .transform(Number)
  .pipe(z.number().int().max(365, "Prazo de expiração inválido."))

/**
 * Parâmetros da lista, como chegam da URL (texto). Campo vazio é ausente: a leitura da URL
 * descarta `?campo=` antes da validação (ver `readDeletedLeadParams`).
 */
export const deletedLeadListParamsSchema = z
  .object({
    page: positiveIntegerParam.optional(),
    pageSize: pageSizeParam.optional(),
    sort: z.enum(["deletedAt", "purgeAfter"]).optional(),
    dir: z.enum(["asc", "desc"]).optional(),
    q: z.string().trim().max(120, "Busca muito longa.").optional(),
    from: dayParam.optional(),
    to: dayParam.optional(),
    deletedBy: z.uuid({ message: "Usuário inválido." }).optional(),
    sdr: z.uuid({ message: "SDR inválido." }).optional(),
    closer: z.uuid({ message: "Closer inválido." }).optional(),
    status: z.string().trim().min(1).max(64).optional(),
    source: z.enum(LEAD_AUDIT_SOURCE_VALUES).optional(),
    expiresInDays: expiresInDaysParam.optional(),
    kind: z.enum(BACKOFFICE_LEAD_KIND_VALUES).optional(),
  })
  .refine((params) => !params.from || !params.to || params.from <= params.to, {
    message: "Período inválido: a data inicial é posterior à final.",
    path: ["to"],
  })

export type DeletedLeadListParams = z.infer<typeof deletedLeadListParamsSchema>

/** Lê a URL e descarta campos vazios. Não valida: quem valida é `deletedLeadListParamsSchema`. */
export function readDeletedLeadParams(searchParams: URLSearchParams): Record<string, string> {
  const params: Record<string, string> = {}
  searchParams.forEach((value, key) => {
    if (value !== "") params[key] = value
  })
  return params
}

/** Leads que o escopo do backoffice cobre. Sem parâmetro, mostra os dois tipos. */
export function backofficeLeadKinds(kind: BackofficeLeadKindParam | undefined): DeletedLeadKind[] {
  if (kind === "studio") return ["studio"]
  if (kind === "backoffice") return ["backoffice"]
  return ["studio", "backoffice"]
}

export const CLIENT_FILTER_INVALID_MESSAGE = "Cliente inválido: informe o identificador do cliente (UUID)."
export const CLIENT_FILTER_KIND_CONFLICT_MESSAGE =
  "O filtro por cliente só vale para leads de estúdio: não combine masterId com kind=backoffice."

export type BackofficeDeletedLeadScopeResult = { scope: DeletedLeadListScope } | { error: string }

/**
 * Escopo da lixeira do backoffice. Com `masterId`, vale só para leads de estúdio dos times daquele
 * cliente. Sem ele, o escopo é o de tipo (`kind`), como antes.
 */
export function resolveBackofficeDeletedLeadScope(input: {
  kind: BackofficeLeadKindParam | undefined
  masterId: string | null | undefined
}): BackofficeDeletedLeadScopeResult {
  const masterId = input.masterId ?? null
  if (masterId === null) {
    return { scope: { kind: "backoffice", leadKinds: backofficeLeadKinds(input.kind) } }
  }
  if (!z.uuid().safeParse(masterId).success) return { error: CLIENT_FILTER_INVALID_MESSAGE }
  if (input.kind === "backoffice") return { error: CLIENT_FILTER_KIND_CONFLICT_MESSAGE }
  return { scope: { kind: "backoffice", leadKinds: ["studio"], masterId } }
}

/**
 * Monta a consulta do repositório. Datas de filtro são dias em America/Sao_Paulo: o dia final
 * entra inteiro (o limite é o começo do dia seguinte, exclusivo). "Expira em N dias" = a purga cai
 * até o fim do dia de hoje + N (no calendário de São Paulo).
 */
export function toDeletedLeadListQuery(
  params: DeletedLeadListParams,
  scope: DeletedLeadListScope,
  now: Date,
): DeletedLeadListQuery {
  const expiresInDays = params.expiresInDays
  return {
    scope,
    page: params.page ?? 1,
    pageSize: (params.pageSize ?? DEFAULT_DELETED_LEAD_PAGE_SIZE) as DeletedLeadPageSize,
    sort: params.sort ?? "deletedAt",
    dir: params.dir ?? "desc",
    q: params.q ?? null,
    from: params.from ? saoPauloDayStart(params.from) : null,
    toExclusive: params.to ? saoPauloDayStart(addDays(params.to, 1)) : null,
    deletedBy: params.deletedBy ?? null,
    sdr: params.sdr ?? null,
    closer: params.closer ?? null,
    status: params.status ?? null,
    source: params.source ?? null,
    purgeBefore:
      expiresInDays === undefined
        ? null
        : saoPauloDayStart(addDays(saoPauloDay(now), expiresInDays + 1)),
    now,
  }
}

/** Início de um dia de São Paulo. Sem horário de verão desde 2019: o deslocamento é fixo. */
export function saoPauloDayStart(day: string): Date {
  return new Date(`${day}T00:00:00.000-03:00`)
}

/** Dia de calendário de São Paulo (AAAA-MM-DD) de um instante. */
export function saoPauloDay(instant: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(instant)
}

export function addDays(day: string, amount: number): string {
  const date = new Date(`${day}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + amount)
  return date.toISOString().slice(0, 10)
}

function isRealDay(day: string): boolean {
  const date = new Date(`${day}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day
}
