import { beforeEach, describe, expect, it, mock } from "bun:test"

mock.module("@/lib/utils/app-url", () => ({
  getAppUrl: () => "https://app.example.test",
}))

const sendDelinquencyReminderEmailMock = mock(
  async (_data: { userEmail: string; tier: string; [key: string]: unknown }) => ({
    success: true,
    error: undefined as string | undefined,
  })
)
mock.module("@/lib/services/EmailService", () => ({
  createEmailService: () => ({
    sendDelinquencyReminderEmail: sendDelinquencyReminderEmailMock,
  }),
}))

const findPastDueSubscriptionsInGraceMock = mock(
  async (_params: { take: number; graceStart: Date; afterProfileId?: string }) => [] as unknown[]
)
const hasDelinquencyNoticeSinceMock = mock(
  async (_params: { profileId: string; eventType: string | null; changeType: string; since: Date }) => false
)
const recordDelinquencyNoticeMock = mock(
  async (_input: { profileId: string; eventType: string | null; [key: string]: unknown }) => {}
)
mock.module("@/app/api/infra/data/repositories/billing/BillingEngineRepository", () => ({
  billingEngineRepository: {
    findPastDueSubscriptionsInGrace: findPastDueSubscriptionsInGraceMock,
    hasDelinquencyNoticeSince: hasDelinquencyNoticeSinceMock,
    recordDelinquencyNotice: recordDelinquencyNoticeMock,
  },
}))

const { OverdueReminderUseCase } = await import("./OverdueReminderUseCase")

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000)
}

// A data de vencimento é sempre contada a partir da mais antiga (assinatura ou perfil).
function makeRowWithProfileDue(profileDueDaysAgo: number, subscriptionDueDaysAgo: number) {
  const row = makeRow({ subscriptionNextDueDate: daysAgo(subscriptionDueDaysAgo) })
  return { ...row, profile: { ...row.profile, subscriptionNextDueDate: daysAgo(profileDueDaysAgo) } }
}

function makeRow(overrides: Record<string, unknown> = {}) {
  return {
    profileId: "profile-1",
    asaasSubscriptionId: "sub_1",
    subscriptionStartDate: new Date("2026-01-01"),
    subscriptionNextDueDate: daysAgo(1),
    profile: {
      email: "cliente@example.com",
      fullName: "Cliente Exemplo",
      supabaseId: "supabase-1",
      timezone: "America/Sao_Paulo",
      subscriptionNextDueDate: null,
    },
    ...overrides,
  }
}

describe("OverdueReminderUseCase.processOverdueReminders — avisos da carência", () => {
  beforeEach(() => {
    findPastDueSubscriptionsInGraceMock.mockReset()
    findPastDueSubscriptionsInGraceMock.mockImplementation(async () => [])
    hasDelinquencyNoticeSinceMock.mockReset()
    hasDelinquencyNoticeSinceMock.mockImplementation(async () => false)
    sendDelinquencyReminderEmailMock.mockReset()
    sendDelinquencyReminderEmailMock.mockImplementation(async () => ({
      success: true,
      error: undefined,
    }))
    recordDelinquencyNoticeMock.mockReset()
    recordDelinquencyNoticeMock.mockImplementation(async () => {})
  })

  it("dia 1 de atraso → envia o aviso do início da carência para o e-mail do master, com a data limite e o link do pagamento", async () => {
    findPastDueSubscriptionsInGraceMock.mockImplementation(async () => [makeRow({ subscriptionNextDueDate: daysAgo(1) })])

    const output = await new OverdueReminderUseCase().processOverdueReminders()

    expect(output.isValid).toBe(true)
    expect(sendDelinquencyReminderEmailMock).toHaveBeenCalledTimes(1)
    const sent = sendDelinquencyReminderEmailMock.mock.calls[0][0] as unknown as {
      userEmail: string
      tier: string
      manageUrl: string
      graceUntilLabel: string
    }
    expect(sent.userEmail).toBe("cliente@example.com")
    expect(sent.tier).toBe("grace_started")
    expect(sent.manageUrl).toMatch(/\/pagamento\/supabase-1$/)
    expect(sent.graceUntilLabel).toMatch(/^\d{2}\/\d{2}\/\d{4}$/)
    // Aviso não é transição de status: grava a marca sem eventType, só com o changeType do aviso.
    expect(recordDelinquencyNoticeMock.mock.calls[0][0]).toMatchObject({
      profileId: "profile-1",
      eventType: null,
      changeType: "delinquency_grace_started",
    })
  })

  it("dia 4 de atraso (último antes do somente leitura) → envia o aviso do último dia", async () => {
    findPastDueSubscriptionsInGraceMock.mockImplementation(async () => [makeRow({ subscriptionNextDueDate: daysAgo(4) })])

    await new OverdueReminderUseCase().processOverdueReminders()

    expect(sendDelinquencyReminderEmailMock.mock.calls[0][0]).toMatchObject({ tier: "grace_last_day" })
    expect(recordDelinquencyNoticeMock.mock.calls[0][0]).toMatchObject({ changeType: "delinquency_grace_last_day" })
  })

  it("conta em modo somente leitura (dia 5 em diante) não recebe e-mail", async () => {
    findPastDueSubscriptionsInGraceMock.mockImplementation(async () => [
      makeRow({ subscriptionNextDueDate: daysAgo(5) }),
      makeRow({ profileId: "profile-2", subscriptionNextDueDate: daysAgo(20) }),
    ])

    const output = await new OverdueReminderUseCase().processOverdueReminders()

    expect(sendDelinquencyReminderEmailMock).not.toHaveBeenCalled()
    expect(output.result).toMatchObject({ sent: 0, skipped: 2 })
  })

  it("aviso já enviado neste ciclo (dedupe) → não reenvia. Cada aviso tem a própria marca", async () => {
    findPastDueSubscriptionsInGraceMock.mockImplementation(async () => [makeRow({ subscriptionNextDueDate: daysAgo(1) })])
    hasDelinquencyNoticeSinceMock.mockImplementation(async (params) => params.changeType === "delinquency_grace_started")

    const output = await new OverdueReminderUseCase().processOverdueReminders()

    expect(sendDelinquencyReminderEmailMock).not.toHaveBeenCalled()
    expect(output.result).toMatchObject({ deduped: 1 })
  })

  it("controle negativo: sem a marca de dedupe o mesmo aviso sai", async () => {
    findPastDueSubscriptionsInGraceMock.mockImplementation(async () => [makeRow({ subscriptionNextDueDate: daysAgo(1) })])

    await new OverdueReminderUseCase().processOverdueReminders()

    expect(sendDelinquencyReminderEmailMock).toHaveBeenCalledTimes(1)
  })

  it("vencimento efetivo já fora da carência (perfil mais antigo) → não manda aviso", async () => {
    findPastDueSubscriptionsInGraceMock.mockImplementation(async () => [makeRowWithProfileDue(8, 1)])

    await new OverdueReminderUseCase().processOverdueReminders()

    expect(sendDelinquencyReminderEmailMock).not.toHaveBeenCalled()
  })

  it("consulta a carência com o corte em hoje - 5 dias", async () => {
    await new OverdueReminderUseCase().processOverdueReminders()

    const params = findPastDueSubscriptionsInGraceMock.mock.calls[0][0]
    const expected = Date.now() - 5 * 24 * 60 * 60 * 1000
    expect(Math.abs(params.graceStart.getTime() - expected)).toBeLessThan(5_000)
  })

  it("sem e-mail no perfil → pula sem enviar", async () => {
    const row = makeRow({ subscriptionNextDueDate: daysAgo(1) })
    findPastDueSubscriptionsInGraceMock.mockImplementation(async () => [
      { ...row, profile: { ...row.profile, email: "" } },
    ])

    const output = await new OverdueReminderUseCase().processOverdueReminders()

    expect(sendDelinquencyReminderEmailMock).not.toHaveBeenCalled()
    expect(output.result).toMatchObject({ skipped: 1 })
  })

  it("falha no envio conta como falha e não grava marca", async () => {
    findPastDueSubscriptionsInGraceMock.mockImplementation(async () => [makeRow({ subscriptionNextDueDate: daysAgo(1) })])
    sendDelinquencyReminderEmailMock.mockImplementation(async () => ({ success: false, error: "resend fora" }))

    const output = await new OverdueReminderUseCase().processOverdueReminders()

    expect(output.result).toMatchObject({ failed: 1, sent: 0 })
    expect(recordDelinquencyNoticeMock).not.toHaveBeenCalled()
  })

  it("falha ao gravar a marca de dedupe invalida o Output — withCronAudit precisa marcar falha e alertar", async () => {
    findPastDueSubscriptionsInGraceMock.mockImplementation(async () => [makeRow({ subscriptionNextDueDate: daysAgo(1) })])
    recordDelinquencyNoticeMock.mockImplementation(async () => {
      throw new Error("db down")
    })

    const output = await new OverdueReminderUseCase().processOverdueReminders()

    expect(output.isValid).toBe(false)
    expect(output.errorMessages.join(" ")).toContain("1")
    // O e-mail FOI enviado — a falha é só na marca.
    expect(output.result).toMatchObject({ sent: 1, noticeLogFailed: 1 })
  })

  it("marca gravada com sucesso mantém isValid=true", async () => {
    findPastDueSubscriptionsInGraceMock.mockImplementation(async () => [makeRow({ subscriptionNextDueDate: daysAgo(1) })])

    const output = await new OverdueReminderUseCase().processOverdueReminders()

    expect(output.isValid).toBe(true)
    expect(output.result).toMatchObject({ sent: 1, noticeLogFailed: 0 })
  })

  it("pagina pela carência e para no teto de e-mails por execução", async () => {
    const rows = Array.from({ length: 200 }, (_, i) =>
      makeRow({ profileId: `p-${String(i).padStart(4, "0")}`, subscriptionNextDueDate: daysAgo(1) })
    )
    findPastDueSubscriptionsInGraceMock.mockImplementation(async (params) =>
      params.afterProfileId ? [makeRow({ profileId: "p-9999", subscriptionNextDueDate: daysAgo(1) })] : rows
    )

    const output = await new OverdueReminderUseCase().processOverdueReminders()

    // Orçamento de 200 e-mails gasto na primeira página: a segunda nem é consultada.
    expect(output.result).toMatchObject({ sent: 200 })
    expect(findPastDueSubscriptionsInGraceMock).toHaveBeenCalledTimes(1)
  })
})
