import { Output } from "@/lib/output"
import {
  backofficeEmailDispatchLogsRepository,
} from "@/app/api/infra/data/repositories/backoffice/backofficeEmailDispatchLogs/BackofficeEmailDispatchLogsRepository"
import type {
  BackofficeUnifiedEmailLogItem,
  BackofficeUnifiedEmailSource,
  IBackofficeEmailDispatchLogsRepository,
} from "@/app/api/infra/data/repositories/backoffice/backofficeEmailDispatchLogs/IBackofficeEmailDispatchLogsRepository"
import {
  resendEmailEnrichmentService,
  type IResendEmailContentFetcher,
} from "@/app/api/services/resend/ResendEmailEnrichmentService"
import type {
  BackofficeEmailDispatchLogsQuery,
  IBackofficeEmailDispatchLogsUseCase,
} from "./IBackofficeEmailDispatchLogsUseCase"

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const MAX_PAGE_SIZE = 50
const DEFAULT_PAGE_SIZE = 10

function normalizePagination(page?: number, pageSize?: number) {
  const safePage = Number.isFinite(page) && (page ?? 0) >= 1 ? Math.floor(page!) : 1
  const safeSize =
    Number.isFinite(pageSize) && (pageSize ?? 0) >= 1
      ? Math.min(MAX_PAGE_SIZE, Math.floor(pageSize!))
      : DEFAULT_PAGE_SIZE
  return { page: safePage, pageSize: safeSize }
}

function buildPaginationMeta(page: number, pageSize: number, totalItems: number) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  return {
    page,
    pageSize,
    totalItems,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
  }
}

function serializeLogItem(item: BackofficeUnifiedEmailLogItem) {
  return {
    ...item,
    sentAt: item.sentAt ? item.sentAt.toISOString() : null,
    deliveredAt: item.deliveredAt ? item.deliveredAt.toISOString() : null,
    openedAt: item.openedAt ? item.openedAt.toISOString() : null,
    clickedAt: item.clickedAt ? item.clickedAt.toISOString() : null,
    bouncedAt: item.bouncedAt ? item.bouncedAt.toISOString() : null,
    complainedAt: item.complainedAt ? item.complainedAt.toISOString() : null,
    createdAt: item.createdAt.toISOString(),
    events: item.events.map((event) => ({
      id: event.id,
      type: event.type,
      occurredAt: event.occurredAt.toISOString(),
      metadata: event.metadata,
    })),
  }
}

export class BackofficeEmailDispatchLogsUseCase implements IBackofficeEmailDispatchLogsUseCase {
  constructor(
    private readonly repository: IBackofficeEmailDispatchLogsRepository = backofficeEmailDispatchLogsRepository,
    private readonly enrichmentService: IResendEmailContentFetcher = resendEmailEnrichmentService
  ) {}

  async listByProfile(profileId: string, query: BackofficeEmailDispatchLogsQuery): Promise<Output> {
    if (!UUID_REGEX.test(profileId)) {
      return new Output(false, [], ["ID de usuário inválido"], null)
    }

    const profile = await this.repository.findProfileById(profileId)
    if (!profile) {
      return new Output(false, [], ["Usuário não encontrado"], null)
    }

    const { page, pageSize } = normalizePagination(query.page, query.pageSize)
    const result = await this.repository.listUnifiedLogs({
      profiles: [profile],
      filters: query.filters ?? {},
      page,
      pageSize,
    })

    return new Output(true, ["E-mails disparados carregados com sucesso"], [], {
      items: result.items.map(serializeLogItem),
      pagination: buildPaginationMeta(page, pageSize, result.totalItems),
    })
  }

  async listByClientMaster(
    masterId: string,
    query: BackofficeEmailDispatchLogsQuery
  ): Promise<Output> {
    if (!UUID_REGEX.test(masterId)) {
      return new Output(false, [], ["ID de cliente inválido"], null)
    }

    const profiles = await this.repository.findClientAccountProfiles(masterId)
    if (profiles.length === 0) {
      return new Output(false, [], ["Cliente não encontrado"], null)
    }

    const { page, pageSize } = normalizePagination(query.page, query.pageSize)
    const result = await this.repository.listUnifiedLogs({
      profiles,
      filters: query.filters ?? {},
      page,
      pageSize,
    })

    return new Output(true, ["E-mails enviados do cliente carregados com sucesso"], [], {
      items: result.items.map(serializeLogItem),
      members: profiles.map((p) => ({
        id: p.id,
        fullName: p.fullName,
        email: p.email,
      })),
      pagination: buildPaginationMeta(page, pageSize, result.totalItems),
    })
  }

  async getPreview(source: BackofficeUnifiedEmailSource, id: string): Promise<Output> {
    if (!UUID_REGEX.test(id)) {
      return new Output(false, [], ["ID de disparo inválido"], null)
    }

    if (source !== "dispatch" && source !== "campaign_log") {
      return new Output(false, [], ["Origem de e-mail inválida"], null)
    }

    const record = await this.repository.findPreviewBySource(source, id)
    if (!record) {
      return new Output(false, [], ["Registro de e-mail não encontrado"], null)
    }

    let htmlContent = record.htmlContent
    let textContent = record.textContent
    let fallbackFromResend = false

    if (!htmlContent && !textContent && record.resendEmailId) {
      const resendContent = await this.enrichmentService.fetchEmailContent(record.resendEmailId)
      if (resendContent) {
        htmlContent = resendContent.html
        textContent = resendContent.text
        fallbackFromResend = Boolean(htmlContent || textContent)
      }
    }

    return new Output(true, ["Pré-visualização carregada com sucesso"], [], {
      id: record.id,
      source: record.source,
      recipientEmail: record.recipientEmail,
      recipientKind: record.recipientKind,
      provider: record.provider,
      category: record.category,
      subject: record.subject,
      htmlContent,
      textContent,
      templateName: record.templateName,
      campaignName: record.campaignName,
      status: record.status,
      errorMessage: record.errorMessage,
      resendEmailId: record.resendEmailId,
      fallbackFromResend,
      sentAt: record.sentAt ? record.sentAt.toISOString() : null,
      deliveredAt: record.deliveredAt ? record.deliveredAt.toISOString() : null,
      openedAt: record.openedAt ? record.openedAt.toISOString() : null,
      clickedAt: record.clickedAt ? record.clickedAt.toISOString() : null,
      bouncedAt: record.bouncedAt ? record.bouncedAt.toISOString() : null,
      complainedAt: record.complainedAt ? record.complainedAt.toISOString() : null,
      createdAt: record.createdAt.toISOString(),
      events: record.events.map((event) => ({
        id: event.id,
        type: event.type,
        occurredAt: event.occurredAt.toISOString(),
        metadata: event.metadata,
      })),
    })
  }
}

export const backofficeEmailDispatchLogsUseCase = new BackofficeEmailDispatchLogsUseCase()
