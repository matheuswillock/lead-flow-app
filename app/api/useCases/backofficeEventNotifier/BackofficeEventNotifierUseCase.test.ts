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
    eventKey: PURCHASE_CONFIRMED_EVENT_KEY,
    idempotencyKey: "purchase_confirmed:adhesion:pay_1",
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
  let config = initialConfig
  const deliveries = new Map<string, BackofficeEventNotifierDelivery>()

  return {
    findConfigByEventKey: mock(async () => config),
    upsertConfig: mock(async (input) => {
      config = makeConfig({
        isEnabled: input.isEnabled,
        webhookUrl: input.webhookUrl,
        bodyTemplate: input.bodyTemplate,
      })
      return config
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
        idempotencyKey: input.idempotencyKey,
        saleOrigin: input.saleOrigin,
        targetUrl: input.targetUrl,
        payload: input.payload as BackofficeEventNotifierDelivery["payload"],
      })
      deliveries.set(created.id, created)
      return { delivery: created, created: true }
    }),
    claimDeliveryForProcessing: mock(async (id) => {
      const current = deliveries.get(id)
      if (!current || (current.status !== "pending" && current.status !== "failed")) return false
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
    listDeliveries: mock(async () => Array.from(deliveries.values())),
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
    const result = output.result as { discordBodyTemplate: string }
    expect(result.discordBodyTemplate).toContain("\"content\"")
    expect(result.discordBodyTemplate).toContain("\"embeds\"")
  })
})
