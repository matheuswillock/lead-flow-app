import { Output } from "@/lib/output"
import {
  addDaysInTz,
  endOfDayInTz,
  endOfMonthInTz,
  DEFAULT_TZ,
  parseDateKeyToUtc,
  resolveTimezone,
  startOfDayInTz,
  startOfMonthInTz,
} from "@/lib/dates"
import type { IBackofficeClientInvoicesRepository } from "@/app/api/infra/data/repositories/backoffice/ClientInvoicesRepository/IBackofficeClientInvoicesRepository"
import type { IBackofficePlatformUsersRepository } from "@/app/api/infra/data/repositories/backoffice/PlatformUsersRepository/IBackofficePlatformUsersRepository"
import {
  dedupeInvoices,
  type ClientInvoiceStatusGroup,
  type InvoiceRecord,
} from "@/app/api/services/backofficeInvoices/clientInvoice"
import type { InvoiceNotificationSource } from "@/app/api/services/backofficeInvoices/InvoiceNotificationSource"
import type { InvoiceSource, InvoiceSourceContext } from "@/app/api/services/backofficeInvoices/InvoiceSource"
import { buildInvoiceHistory } from "@/app/api/services/backofficeInvoices/invoiceHistory"
import type { IBackofficeClientInvoicesUseCase, ListClientInvoicesOptions } from "./IBackofficeClientInvoicesUseCase"

const MIN_PAGE_SIZE = 5
const DEFAULT_PAGE_SIZE = 10
const STATUS_FILTERS: readonly ClientInvoiceStatusGroup[] = ["paid", "overdue", "upcoming", "closed"]
const PERIOD_DAYS = { "7d": 7, "30d": 30, "90d": 90 } as const

const MASTER_NOT_FOUND = "Usuário master não encontrado"
const INVOICE_NOT_FOUND = "Fatura não encontrada"

type StatusFilter = ClientInvoiceStatusGroup | "all"
type PeriodFilter = keyof typeof PERIOD_DAYS | "this_month" | "all"

export type BackofficeClientInvoicesDependencies = {
  readonly masters: Pick<IBackofficePlatformUsersRepository, "findMasterUserBillingById">
  readonly sources: readonly InvoiceSource[]
  readonly notificationSources: readonly InvoiceNotificationSource[]
  readonly attempts: Pick<IBackofficeClientInvoicesRepository, "listProviderAttempts">
  readonly now?: () => Date
}

type Located =
  | { readonly record: InvoiceRecord; readonly context: InvoiceSourceContext }
  | { readonly failure: Output }

const failure = (message: string) => new Output(false, [], [message], null)

/**
 * Faturas de um cliente vistas pelo backoffice, reunidas de todas as origens registradas. Uma origem
 * que falha não esconde as demais: a resposta diz quais ficaram incompletas.
 */
export class BackofficeClientInvoicesUseCase implements IBackofficeClientInvoicesUseCase {
  constructor(private readonly dependencies: BackofficeClientInvoicesDependencies) {}

  async list(masterProfileId: string, options: ListClientInvoicesOptions): Promise<Output> {
    try {
      const context = await this.loadContext(masterProfileId, options.timezone)
      if (!context) return failure(MASTER_NOT_FOUND)

      const status = parseStatusFilter(options.status)
      const period = parsePeriodFilter(options.period)
      const { records, incompleteSources } = await this.loadRecords(context)
      const matching = dedupeInvoices(records)
        .filter(({ invoice }) => status === "all" || invoice.statusGroup === status)
        .filter(({ invoice }) => matchesPeriod(invoice.dueDate, period, context))
        .sort((a, b) => b.sortDate - a.sortDate)

      return new Output(true, [], [], {
        ...paginate(matching, options),
        summary: summarize(matching),
        filters: { status, period },
        incompleteSources,
      })
    } catch (error) {
      console.error("[BackofficeClientInvoicesUseCase][list]", { masterProfileId, error })
      return failure("Erro ao carregar faturas do cliente")
    }
  }

  async getById(masterProfileId: string, invoiceId: string): Promise<Output> {
    try {
      const located = await this.locate(masterProfileId, invoiceId)
      if ("failure" in located) return located.failure
      const { master } = located.context
      return new Output(true, [], [], {
        ...located.record.invoice,
        customerName: master.fullName ?? master.email,
      })
    } catch (error) {
      console.error("[BackofficeClientInvoicesUseCase][getById]", { masterProfileId, invoiceId, error })
      return failure("Erro ao carregar detalhes da fatura")
    }
  }

  async getHistory(masterProfileId: string, invoiceId: string): Promise<Output> {
    try {
      const located = await this.locate(masterProfileId, invoiceId)
      if ("failure" in located) return located.failure
      const { record, context } = located
      const [providerAttempts, notifications] = await Promise.all([
        this.dependencies.attempts.listProviderAttempts(record.attemptOwners),
        this.loadNotifications(record, masterProfileId),
      ])
      return new Output(true, [], [], {
        events: buildInvoiceHistory({
          record,
          providerAttempts,
          notifications: notifications.items,
          now: context.now,
        }),
        incompleteChannels: notifications.incompleteChannels,
      })
    } catch (error) {
      console.error("[BackofficeClientInvoicesUseCase][getHistory]", { masterProfileId, invoiceId, error })
      return failure("Erro ao carregar o histórico da fatura")
    }
  }

  private async loadContext(masterProfileId: string, timezone?: string): Promise<InvoiceSourceContext | null> {
    const master = await this.dependencies.masters.findMasterUserBillingById(masterProfileId)
    if (!master) return null
    return {
      master,
      timezone: resolveTimezone(timezone ?? DEFAULT_TZ),
      now: this.dependencies.now?.() ?? new Date(),
    }
  }

  private async loadRecords(context: InvoiceSourceContext) {
    const { sources } = this.dependencies
    const results = await Promise.allSettled(sources.map((source) => source.list(context)))
    const incompleteSources: string[] = []
    const records = results.flatMap((result, index) => {
      if (result.status === "fulfilled") {
        if (result.value.partial) incompleteSources.push(sources[index].key)
        return result.value.records
      }
      incompleteSources.push(sources[index].key)
      console.error("[BackofficeClientInvoicesUseCase][source]", {
        source: sources[index].key,
        masterProfileId: context.master.id,
        error: result.reason,
      })
      return []
    })
    return { records, incompleteSources }
  }

  /** Só devolve fatura do próprio cliente: toda origem consulta a partir do master. */
  private async locate(masterProfileId: string, invoiceId: string): Promise<Located> {
    if (!invoiceId?.trim()) return { failure: failure("ID da fatura é obrigatório") }
    const context = await this.loadContext(masterProfileId)
    if (!context) return { failure: failure(MASTER_NOT_FOUND) }

    const listed = this.dependencies.sources.filter((source) => !source.find)
    const results = await Promise.allSettled(listed.map((source) => source.list(context)))
    const records = results.flatMap((result) => (result.status === "fulfilled" ? result.value.records : []))
    const record =
      records.find((item) => item.invoice.id === invoiceId) ??
      records.find((item) => item.aliases.includes(invoiceId))
    if (record) return { record, context }

    for (const source of this.dependencies.sources) {
      const found = await source.find?.(context, invoiceId)
      if (found) return { record: found, context }
    }
    // Com uma origem fora do ar não dá para afirmar que a fatura não existe.
    const failed = results.find((result) => result.status === "rejected")
    if (failed) throw failed.reason
    return { failure: failure(INVOICE_NOT_FOUND) }
  }

  private async loadNotifications(record: InvoiceRecord, profileId: string) {
    const { notificationSources } = this.dependencies
    const results = await Promise.allSettled(
      notificationSources.map((source) => source.list({ profileId, sourceIds: record.notificationSourceIds }))
    )
    const incompleteChannels: string[] = []
    const items = results.flatMap((result, index) => {
      if (result.status === "fulfilled") return result.value
      const { channel } = notificationSources[index]
      incompleteChannels.push(channel)
      console.error("[BackofficeClientInvoicesUseCase][notifications]", { channel, profileId, error: result.reason })
      return []
    })
    return { items, incompleteChannels }
  }
}

function parseStatusFilter(value: string | undefined): StatusFilter {
  return STATUS_FILTERS.find((status) => status === value) ?? "all"
}

function parsePeriodFilter(value: string | undefined): PeriodFilter {
  if (value === "this_month") return value
  return value && value in PERIOD_DAYS ? (value as keyof typeof PERIOD_DAYS) : "all"
}

function matchesPeriod(
  dueDate: string | null,
  period: PeriodFilter,
  { now, timezone }: InvoiceSourceContext
): boolean {
  if (period === "all") return true
  if (!dueDate) return false
  const [start, end] =
    period === "this_month"
      ? [startOfMonthInTz(now, timezone), endOfMonthInTz(now, timezone)]
      : [startOfDayInTz(addDaysInTz(now, -PERIOD_DAYS[period], timezone), timezone), endOfDayInTz(now, timezone)]
  const due = parseDateKeyToUtc(dueDate, timezone)
  return due >= start && due <= end
}

function paginate(records: readonly InvoiceRecord[], options: ListClientInvoicesOptions) {
  const pageSize = Math.max(options.pageSize || DEFAULT_PAGE_SIZE, MIN_PAGE_SIZE)
  const totalItems = records.length
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const page = Math.min(Math.max(options.page || 1, 1), totalPages)
  const offset = (page - 1) * pageSize
  return {
    items: records.slice(offset, offset + pageSize).map(({ invoice }) => invoice),
    pagination: {
      page,
      pageSize,
      totalItems,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
  }
}

function summarize(records: readonly InvoiceRecord[]) {
  const count = (group: ClientInvoiceStatusGroup) =>
    records.filter(({ invoice }) => invoice.statusGroup === group).length
  return { charged: count("paid"), upcoming: count("upcoming"), overdue: count("overdue"), closed: count("closed") }
}
