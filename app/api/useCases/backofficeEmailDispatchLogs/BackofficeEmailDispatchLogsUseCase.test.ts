import { describe, expect, it, mock } from "bun:test"
import { BackofficeEmailDispatchLogsUseCase } from "./BackofficeEmailDispatchLogsUseCase"
import type {
  BackofficeEmailDispatchPreviewRecord,
  BackofficeUnifiedEmailLogItem,
  IBackofficeEmailDispatchLogsRepository,
} from "@/app/api/infra/data/repositories/backoffice/backofficeEmailDispatchLogs/IBackofficeEmailDispatchLogsRepository"
import type { IResendEmailContentFetcher } from "@/app/api/services/resend/ResendEmailEnrichmentService"

const PROFILE_ID = "11111111-1111-4111-8111-111111111111"
const MASTER_ID = "22222222-2222-4222-8222-222222222222"
const DISPATCH_ID = "33333333-3333-4333-8333-333333333333"

function buildUnifiedItem(overrides: Partial<BackofficeUnifiedEmailLogItem> = {}): BackofficeUnifiedEmailLogItem {
  return {
    id: DISPATCH_ID,
    source: "dispatch",
    profileId: PROFILE_ID,
    profileName: "Corretor Teste",
    recipientEmail: "corretor@example.com",
    recipientKind: "account",
    provider: "resend",
    category: "welcome",
    subject: "Bem-vindo ao Corretor Studio",
    status: "clicked",
    errorMessage: null,
    campaignName: null,
    templateName: null,
    hasPreview: true,
    resendEmailId: "re_123",
    sentAt: new Date("2026-12-01T10:00:00.000Z"),
    deliveredAt: new Date("2026-12-01T10:00:05.000Z"),
    openedAt: new Date("2026-12-01T10:01:00.000Z"),
    clickedAt: new Date("2026-12-01T10:02:00.000Z"),
    bouncedAt: null,
    complainedAt: null,
    createdAt: new Date("2026-12-01T10:00:00.000Z"),
    events: [
      {
        id: "44444444-4444-4444-8444-444444444444",
        type: "clicked",
        occurredAt: new Date("2026-12-01T10:02:00.000Z"),
        metadata: { link: "https://corretorstudio.com/app" },
      },
    ],
    ...overrides,
  }
}

function buildRepositoryMock(
  overrides: Partial<IBackofficeEmailDispatchLogsRepository> = {}
): IBackofficeEmailDispatchLogsRepository {
  return {
    findProfileById: mock(async () => ({
      id: PROFILE_ID,
      fullName: "Corretor Teste",
      email: "corretor@example.com",
      googleEmail: null,
    })),
    findClientAccountProfiles: mock(async () => [
      {
        id: MASTER_ID,
        fullName: "Master Teste",
        email: "master@example.com",
        googleEmail: null,
      },
      {
        id: PROFILE_ID,
        fullName: "Corretor Teste",
        email: "corretor@example.com",
        googleEmail: null,
      },
    ]),
    listUnifiedLogs: mock(async () => ({
      items: [buildUnifiedItem()],
      totalItems: 1,
    })),
    findPreviewBySource: mock(async (): Promise<BackofficeEmailDispatchPreviewRecord | null> => ({
      id: DISPATCH_ID,
      source: "dispatch",
      recipientEmail: "corretor@example.com",
      recipientKind: "account",
      provider: "resend",
      category: "welcome",
      subject: "Bem-vindo ao Corretor Studio",
      htmlContent: "<p>Olá!</p>",
      textContent: "Olá!",
      templateName: null,
      campaignName: null,
      status: "clicked",
      errorMessage: null,
      resendEmailId: "re_123",
      sentAt: new Date("2026-12-01T10:00:00.000Z"),
      deliveredAt: new Date("2026-12-01T10:00:05.000Z"),
      openedAt: new Date("2026-12-01T10:01:00.000Z"),
      clickedAt: new Date("2026-12-01T10:02:00.000Z"),
      bouncedAt: null,
      complainedAt: null,
      createdAt: new Date("2026-12-01T10:00:00.000Z"),
      events: [],
    })),
    ...overrides,
  }
}

function buildEnrichmentMock(
  overrides: Partial<IResendEmailContentFetcher> = {}
): IResendEmailContentFetcher {
  return {
    fetchEmailContent: mock(async () => null),
    ...overrides,
  }
}

describe("BackofficeEmailDispatchLogsUseCase", () => {
  it("lista logs unificados de um usuário com eventos e paginação", async () => {
    const repo = buildRepositoryMock()
    const useCase = new BackofficeEmailDispatchLogsUseCase(repo, buildEnrichmentMock())

    const output = await useCase.listByProfile(PROFILE_ID, { page: 1, pageSize: 10 })

    expect(output.isValid).toBe(true)
    const result = output.result as {
      items: Array<{ id: string; events: Array<{ metadata: Record<string, unknown> | null }> }>
      pagination: { totalItems: number }
    }
    expect(result.items).toHaveLength(1)
    expect(result.items[0].events[0].metadata).toEqual({ link: "https://corretorstudio.com/app" })
    expect(result.pagination.totalItems).toBe(1)
  })

  it("retorna erro 404 quando usuário não existe", async () => {
    const repo = buildRepositoryMock({
      findProfileById: mock(async () => null),
    })
    const useCase = new BackofficeEmailDispatchLogsUseCase(repo, buildEnrichmentMock())

    const output = await useCase.listByProfile(PROFILE_ID, { page: 1, pageSize: 10 })

    expect(output.isValid).toBe(false)
    expect(output.errorMessages).toContain("Usuário não encontrado")
  })

  it("lista logs e membros do cliente pelo masterId", async () => {
    const repo = buildRepositoryMock()
    const useCase = new BackofficeEmailDispatchLogsUseCase(repo, buildEnrichmentMock())

    const output = await useCase.listByClientMaster(MASTER_ID, { page: 1, pageSize: 10 })

    expect(output.isValid).toBe(true)
    const result = output.result as {
      items: unknown[]
      members: Array<{ id: string }>
    }
    expect(result.items).toHaveLength(1)
    expect(result.members).toHaveLength(2)
  })

  it("usa fallback do Resend na pré-visualização quando não há snapshot local", async () => {
    const repo = buildRepositoryMock({
      findPreviewBySource: mock(async () => ({
        id: DISPATCH_ID,
        source: "dispatch" as const,
        recipientEmail: "corretor@example.com",
        recipientKind: "account",
        provider: "resend",
        category: "welcome",
        subject: "E-mail antigo",
        htmlContent: null,
        textContent: null,
        templateName: null,
        campaignName: null,
        status: "delivered",
        errorMessage: null,
        resendEmailId: "re_old_123",
        sentAt: new Date("2026-10-01T10:00:00.000Z"),
        deliveredAt: new Date("2026-10-01T10:00:05.000Z"),
        openedAt: null,
        clickedAt: null,
        bouncedAt: null,
        complainedAt: null,
        createdAt: new Date("2026-10-01T10:00:00.000Z"),
        events: [],
      })),
    })
    const enrichment = buildEnrichmentMock({
      fetchEmailContent: mock(async () => ({
        subject: "E-mail antigo",
        html: "<p>Conteúdo recuperado do Resend</p>",
        text: "Conteúdo recuperado do Resend",
      })),
    })
    const useCase = new BackofficeEmailDispatchLogsUseCase(repo, enrichment)

    const output = await useCase.getPreview("dispatch", DISPATCH_ID)

    expect(output.isValid).toBe(true)
    const result = output.result as {
      htmlContent: string | null
      fallbackFromResend: boolean
    }
    expect(result.htmlContent).toBe("<p>Conteúdo recuperado do Resend</p>")
    expect(result.fallbackFromResend).toBe(true)
  })

  it("rejeita ID inválido na pré-visualização", async () => {
    const useCase = new BackofficeEmailDispatchLogsUseCase(
      buildRepositoryMock(),
      buildEnrichmentMock()
    )

    const output = await useCase.getPreview("dispatch", "not-a-uuid")
    expect(output.isValid).toBe(false)
    expect(output.errorMessages).toContain("ID de disparo inválido")
  })
})
