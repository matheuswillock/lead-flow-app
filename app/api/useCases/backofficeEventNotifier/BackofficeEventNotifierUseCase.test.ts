import { describe, expect, it, mock } from "bun:test"
import type { BackofficeEventNotifierConfig, BackofficeEventNotifierDelivery } from "@prisma/client"
import type { IBackofficeEventNotifierRepository } from "@/app/api/infra/data/repositories/backofficeEventNotifier/IBackofficeEventNotifierRepository"
import { BackofficeEventNotifierService } from "@/app/api/services/backofficeEventNotifier/BackofficeEventNotifierService"
import { PURCHASE_CONFIRMED_EVENT_KEY } from "@/app/api/services/backofficeEventNotifier/IBackofficeEventNotifierService"
import { BackofficeEventNotifierUseCase } from "./BackofficeEventNotifierUseCase"

function makeConfig(overrides?: Partial<BackofficeEventNotifierConfig>): BackofficeEventNotifierConfig {
  return {
    id: "cfg-1",
    eventKey: PURCHASE_CONFIRMED_EVENT_KEY,
    name: "Webhook principal",
    isEnabled: true,
    webhookUrl: "https://hooks.exemplo.com/vendas",
    signingSecretCipher: null,
    signingSecretPreview: null,
    bodyTemplate: JSON.stringify({
      event: "{{event}}",
      origin: "{{saleOrigin}}",
      buyer: "{{buyerName}}",
    }),
    updatedByBackofficeUserId: "bo-1",
    createdAt: new Date("2026-11-27T18:00:00.000Z"),
    updatedAt: new Date("2026-11-27T18:00:00.000Z"),
    ...overrides,
  }
}

function makeDelivery(overrides?: Partial<BackofficeEventNotifierDelivery>): BackofficeEventNotifierDelivery {
  return {
    id: "del-1",
    configId: "cfg-1",
    configName: "Webhook principal",
    eventKey: PURCHASE_CONFIRMED_EVENT_KEY,
    idempotencyKey: "purchase_confirmed:cfg-1:adhesion:pay_1",
    saleOrigin: "adhesion",
    status: "pending",
    targetUrl: "https://hooks.exemplo.com/vendas",
    payload: { event: "purchase.confirmed" },
    attemptCount: 0,
    lastStatusCode: null,
    lastResponseBody: null,
    lastError: null,
    nextAttemptAt: null,
    sentAt: null,
    createdAt: new Date("2026-11-27T18:00:00.000Z"),
    updatedAt: new Date("2026-11-27T18:00:00.000Z"),
    ...overrides,
  }
}

function createRepoMock(initialConfig: BackofficeEventNotifierConfig | null): IBackofficeEventNotifierRepository {
  const configs = new Map<string, BackofficeEventNotifierConfig>()
  if (initialConfig) {
    configs.set(initialConfig.id, initialConfig)
  }
  const deliveries = new Map<string, BackofficeEventNotifierDelivery>()

  return {
    findConfigById: mock(async (id) => configs.get(id) ?? null),
    findConfigByEventKey: mock(async (eventKey) => {
      for (const item of configs.values()) {
        if (item.eventKey === eventKey) return item
      }
      return null
    }),
    listConfigsByEventKey: mock(async (eventKey) =>
      Array.from(configs.values()).filter((c) => c.eventKey === eventKey)
    ),
    listEnabledConfigsByEventKey: mock(async (eventKey) =>
      Array.from(configs.values()).filter(
        (c) => c.eventKey === eventKey && c.isEnabled && Boolean(c.webhookUrl)
      )
    ),
    listAllConfigs: mock(async () => Array.from(configs.values())),
    createConfig: mock(async (input) => {
      const created = makeConfig({
        id: `cfg-${configs.size + 1}`,
        eventKey: input.eventKey,
        name: input.name,
        isEnabled: input.isEnabled,
        webhookUrl: input.webhookUrl,
        bodyTemplate: input.bodyTemplate,
      })
      configs.set(created.id, created)
      return created
    }),
    updateConfig: mock(async (input) => {
      const existing = configs.get(input.id)!
      const updated = {
        ...existing,
        name: input.name,
        isEnabled: input.isEnabled,
        webhookUrl: input.webhookUrl,
        bodyTemplate: input.bodyTemplate,
      }
      configs.set(updated.id, updated)
      return updated
    }),
    deleteConfig: mock(async (id) => {
      configs.delete(id)
    }),
    findDeliveryById: mock(async (id) => deliveries.get(id) ?? null),
    findDeliveryByIdempotencyKey: mock(async (key) => {
      for (const item of deliveries.values()) {
        if (item.idempotencyKey === key) return item
      }
      return null
    }),
    createDeliveryIfAbsent: mock(async (input) => {
      for (const item of deliveries.values()) {
        if (item.idempotencyKey === input.idempotencyKey) {
          return { delivery: item, created: false }
        }
      }
      const created = makeDelivery({
        id: `del-${deliveries.size + 1}`,
        configId: input.configId ?? null,
        configName: input.configName ?? null,
        eventKey: input.eventKey,
        idempotencyKey: input.idempotencyKey,
        saleOrigin: input.saleOrigin,
        targetUrl: input.targetUrl,
        payload: input.payload as BackofficeEventNotifierDelivery["payload"],
      })
      deliveries.set(created.id, created)
      return { delivery: created, created: true }
    }),
    claimDeliveryForProcessing: mock(async (id, options) => {
      const current = deliveries.get(id)
      const allowed = options?.allowSent ? ["pending", "failed", "sent"] : ["pending", "failed"]
      if (!current || !allowed.includes(current.status)) return false
      deliveries.set(id, { ...current, status: "processing" })
      return true
    }),
    markDeliveryResult: mock(async (input) => {
      const current = deliveries.get(input.deliveryId)!
      const updated: BackofficeEventNotifierDelivery = {
        ...current,
        status: input.status,
        attemptCount: input.attemptCount,
        lastStatusCode: input.lastStatusCode,
        lastResponseBody: input.lastResponseBody,
        lastError: input.lastError,
        nextAttemptAt: input.nextAttemptAt,
        sentAt: input.sentAt,
      }
      deliveries.set(input.deliveryId, updated)
      return updated
    }),
    listDeliveries: mock(async (eventKey) =>
      Array.from(deliveries.values()).filter((d) => !eventKey || d.eventKey === eventKey)
    ),
    listPendingDeliveries: mock(async () =>
      Array.from(deliveries.values()).filter((d) => d.status === "pending" || d.status === "failed")
    ),
  }
}

describe("BackofficeEventNotifierUseCase", () => {
  it("bloqueia URL privada por SSRF ao salvar configuração", async () => {
    const repo = createRepoMock(null)
    const service = new BackofficeEventNotifierService()
    const useCase = new BackofficeEventNotifierUseCase(repo, service)

    const output = await useCase.updateConfig({
      isEnabled: true,
      webhookUrl: "http://127.0.0.1:8080/hook",
      bodyTemplate: service.getDefaultBodyTemplate(),
      updatedByBackofficeUserId: "bo-1",
    })

    expect(output.isValid).toBe(false)
    expect(output.errorMessages[0]).toContain("rede privada")
  })

  it("ignora disparo quando notificador está desativado", async () => {
    const repo = createRepoMock(makeConfig({ isEnabled: false }))
    const deliver = mock()
    const service = new BackofficeEventNotifierService({ deliver })
    const useCase = new BackofficeEventNotifierUseCase(repo, service)

    const output = await useCase.notifyPurchaseConfirmed({
      saleOrigin: "adhesion",
      saleId: "adh-1",
      paymentId: "pay-1",
      buyerName: "Maria",
      buyerEmail: "maria@teste.com",
      planName: "Pro",
      amountCents: 29700,
      paymentMethod: "PIX",
      provider: "ASAAS",
    })

    expect(output.isValid).toBe(true)
    expect(deliver).not.toHaveBeenCalled()
  })

  it("envia webhook e evita duplicidade pela mesma idempotencyKey", async () => {
    const repo = createRepoMock(makeConfig({ isEnabled: true }))
    const deliver = mock(async () => ({
      ok: true,
      statusCode: 200,
      responseBody: { ok: true },
      errorMessage: null,
    }))
    const service = new BackofficeEventNotifierService({ deliver })
    const useCase = new BackofficeEventNotifierUseCase(repo, service)

    const saleInput = {
      saleOrigin: "subscription_renewal" as const,
      saleId: "sub-1",
      paymentId: "pay-99",
      buyerName: "Carlos",
      buyerEmail: "carlos@teste.com",
      planName: "Renovação Corretor Studio",
      amountCents: 19700,
      paymentMethod: "CREDIT_CARD",
      provider: "ASAAS" as const,
    }

    const first = await useCase.notifyPurchaseConfirmed(saleInput)
    const second = await useCase.notifyPurchaseConfirmed(saleInput)

    expect(first.isValid).toBe(true)
    expect(second.isValid).toBe(true)
    expect(deliver).toHaveBeenCalledTimes(1)
  })

  it("marca como failed com nextAttemptAt quando o destino falha e permite retry", async () => {
    const repo = createRepoMock(makeConfig({ isEnabled: true }))
    let callCount = 0
    const deliver = mock(async () => {
      callCount += 1
      if (callCount === 1) {
        return {
          ok: false,
          statusCode: 503,
          responseBody: "Service Unavailable",
          errorMessage: "HTTP 503",
        }
      }
      return {
        ok: true,
        statusCode: 200,
        responseBody: "OK",
        errorMessage: null,
      }
    })

    const service = new BackofficeEventNotifierService({ deliver })
    const useCase = new BackofficeEventNotifierUseCase(repo, service)

    const first = await useCase.notifyPurchaseConfirmed({
      saleOrigin: "platform_purchase",
      saleId: "pur-1",
      paymentId: "pay-err",
      buyerName: "Ana",
      buyerEmail: "ana@teste.com",
      planName: "Créditos de E-mail",
      amountCents: 9900,
      paymentMethod: "PIX",
      provider: "ABACATE_PAY",
    })

    expect(first.isValid).toBe(false)
    const deliveryId = (first.result as { deliveryId: string }).deliveryId
    const retried = await useCase.retryDelivery(deliveryId)

    expect(retried.isValid).toBe(true)
    expect(deliver).toHaveBeenCalledTimes(2)
  })

  it("permite reenviar manualmente uma entrega que já teve status sent", async () => {
    const repo = createRepoMock(makeConfig({ isEnabled: true }))
    const deliver = mock(async () => ({
      ok: true,
      statusCode: 204,
      responseBody: null,
      errorMessage: null,
    }))
    const service = new BackofficeEventNotifierService({ deliver })
    const useCase = new BackofficeEventNotifierUseCase(repo, service)

    const initial = await useCase.notifyPurchaseConfirmed({
      saleOrigin: "self_checkout",
      saleId: "sale_sent_1",
      paymentId: "pay_sent_1",
      buyerName: "Maria Silva",
      buyerEmail: "maria@corretora.com.br",
      planName: "Corretor Studio Pro",
      amountCents: 29700,
      paymentMethod: "PIX",
      provider: "ASAAS",
    })
    expect(initial.isValid).toBe(true)
    const deliveryId = (initial.result as { deliveryId: string }).deliveryId

    const resent = await useCase.retryDelivery(deliveryId)
    expect(resent.isValid).toBe(true)
    expect(deliver).toHaveBeenCalledTimes(2)
    expect((resent.result as { attemptCount: number }).attemptCount).toBe(2)
  })

  it("não reporta sucesso no retry quando a entrega já está em processamento", async () => {
    const repo = createRepoMock(makeConfig({ isEnabled: true }))
    repo.findDeliveryById = mock(async () => makeDelivery({ status: "processing" }))
    repo.claimDeliveryForProcessing = mock(async () => false)
    const deliver = mock()
    const service = new BackofficeEventNotifierService({ deliver })
    const useCase = new BackofficeEventNotifierUseCase(repo, service)

    const output = await useCase.retryDelivery("del-1")
    expect(output.isValid).toBe(false)
    expect(deliver).not.toHaveBeenCalled()
  })

  it("registra erro HTTP 400 no histórico ao enviar webhook de teste sem agendar retry automático", async () => {
    const repo = createRepoMock(makeConfig({ isEnabled: true }))
    const deliver = mock(async () => ({
      ok: false,
      statusCode: 400,
      responseBody: { message: "Cannot send an empty message", code: 50006 },
      errorMessage: "HTTP 400",
    }))
    const service = new BackofficeEventNotifierService({ deliver })
    const useCase = new BackofficeEventNotifierUseCase(repo, service)

    const output = await useCase.sendTest({
      webhookUrl: "https://discordapp.com/api/webhooks/123/abc",
      bodyTemplate: service.getDefaultBodyTemplate(),
    })

    expect(output.isValid).toBe(false)
    expect(output.errorMessages[0]).toContain("HTTP 400")
    expect(output.errorMessages[0]).toContain("Cannot send an empty message")

    const deliveries = await repo.listDeliveries(PURCHASE_CONFIRMED_EVENT_KEY, 25)
    expect(deliveries).toHaveLength(1)
    expect(deliveries[0]?.saleOrigin).toBe("test")
    expect(deliveries[0]?.status).toBe("failed")
    expect(deliveries[0]?.lastStatusCode).toBe(400)
    expect(deliveries[0]?.nextAttemptAt).toBeNull()
  })

  it("retorna discordBodyTemplate no overview", async () => {
    const repo = createRepoMock(makeConfig({ isEnabled: true }))
    const service = new BackofficeEventNotifierService()
    const useCase = new BackofficeEventNotifierUseCase(repo, service)

    const output = await useCase.getOverview()
    expect(output.isValid).toBe(true)
    const result = output.result as { discordBodyTemplate: string; events: unknown[] }
    expect(result.discordBodyTemplate).toContain("\"content\"")
    expect(result.discordBodyTemplate).toContain("\"embeds\"")
    expect(result.events).toHaveLength(5)
  })

  it("dispara o mesmo evento para múltiplos webhooks configurados e cria logs independentes", async () => {
    const repo = createRepoMock(makeConfig({ id: "cfg-1", name: "Discord Vendas" }))
    const service = new BackofficeEventNotifierService({
      deliver: mock(async () => ({
        ok: true,
        statusCode: 204,
        responseBody: "",
        errorMessage: null,
      })),
    })
    const useCase = new BackofficeEventNotifierUseCase(repo, service)

    await useCase.createConfig({
      eventKey: PURCHASE_CONFIRMED_EVENT_KEY,
      name: "Slack Vendas",
      isEnabled: true,
      webhookUrl: "https://hooks.slack.com/services/T00/B00/XXX",
      bodyTemplate: service.getSlackBodyTemplate("purchase_confirmed"),
      updatedByBackofficeUserId: "bo-1",
    })

    const output = await useCase.notifyPurchaseConfirmed({
      saleOrigin: "self_checkout",
      saleId: "sale-multi-1",
      paymentId: "pay-multi-1",
      buyerName: "Lucas",
      buyerEmail: "lucas@teste.com",
      planName: "Pro",
      amountCents: 29700,
      paymentMethod: "PIX",
      provider: "ASAAS",
    })

    expect(output.isValid).toBe(true)
    const deliveries = await repo.listDeliveries(PURCHASE_CONFIRMED_EVENT_KEY, 25)
    expect(deliveries).toHaveLength(2)
    expect(deliveries.map((d) => d.configName)).toContain("Discord Vendas")
    expect(deliveries.map((d) => d.configName)).toContain("Slack Vendas")
  })

  it("dispara evento new_opportunity para webhooks configurados", async () => {
    const repo = createRepoMock(null)
    const deliver = mock(async () => ({
      ok: true,
      statusCode: 200,
      responseBody: { ok: true },
      errorMessage: null,
    }))
    const service = new BackofficeEventNotifierService({ deliver })
    const useCase = new BackofficeEventNotifierUseCase(repo, service)

    await useCase.createConfig({
      eventKey: "new_opportunity",
      name: "Slack Oportunidades",
      isEnabled: true,
      webhookUrl: "https://hooks.slack.com/services/T00/B00/OPP",
      bodyTemplate: service.getSlackBodyTemplate("new_opportunity"),
      updatedByBackofficeUserId: "bo-1",
    })

    const output = await useCase.notifyNewOpportunity({
      leadId: "lead-opp-1",
      leadName: "Juliana",
      leadEmail: "juliana@corretora.com",
      origin: "landing_page",
      status: "new_opportunity",
    })

    expect(output.isValid).toBe(true)
    expect(deliver).toHaveBeenCalledTimes(1)
    const deliveries = await repo.listDeliveries("new_opportunity", 25)
    expect(deliveries).toHaveLength(1)
    expect(deliveries[0]?.configName).toBe("Slack Oportunidades")
  })

  it("dispara evento waitlist_joined para webhooks configurados", async () => {
    const repo = createRepoMock(null)
    const deliver = mock(async () => ({
      ok: true,
      statusCode: 204,
      responseBody: "",
      errorMessage: null,
    }))
    const service = new BackofficeEventNotifierService({ deliver })
    const useCase = new BackofficeEventNotifierUseCase(repo, service)

    await useCase.createConfig({
      eventKey: "waitlist_joined",
      name: "Discord Lista de Espera",
      isEnabled: true,
      webhookUrl: "https://discord.com/api/webhooks/1/waitlist",
      bodyTemplate: service.getDiscordBodyTemplate("waitlist_joined"),
      updatedByBackofficeUserId: "bo-1",
    })

    const output = await useCase.notifyWaitlistJoined({
      waitlistEntryId: "entry-waitlist-1",
      featureSlug: "discador",
      featureName: "Discador",
      profileId: "prof-waitlist-1",
      userName: "Marcos Silva",
      userEmail: "marcos@corretora.com",
      userPhone: "11999998888",
      userRole: "master",
      accountName: "Conta Alpha",
      teamName: "Equipe Sul",
      notes: "Interesse imediato",
    })

    expect(output.isValid).toBe(true)
    expect(deliver).toHaveBeenCalledTimes(1)
    const deliveries = await repo.listDeliveries("waitlist_joined", 25)
    expect(deliveries).toHaveLength(1)
    expect(deliveries[0]?.configName).toBe("Discord Lista de Espera")
    expect(deliveries[0]?.saleOrigin).toBe("discador")
  })
})
