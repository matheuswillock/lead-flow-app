import { randomUUID } from "node:crypto"
import type { Prisma } from "@prisma/client"
import { Output } from "@/lib/output"
import type { IBackofficeEventNotifierRepository } from "@/app/api/infra/data/repositories/backofficeEventNotifier/IBackofficeEventNotifierRepository"
import { backofficeEventNotifierRepository } from "@/app/api/infra/data/repositories/backofficeEventNotifier/BackofficeEventNotifierRepository"
import {
  BackofficeEventNotifierService,
} from "@/app/api/services/backofficeEventNotifier/BackofficeEventNotifierService"
import { WebhookHttpDeliveryService } from "@/app/api/services/teamWebhook/WebhookHttpDeliveryService"
import {
  PURCHASE_CONFIRMED_EVENT_KEY,
  type IBackofficeEventNotifierService,
  type PurchaseConfirmedEventInput,
} from "@/app/api/services/backofficeEventNotifier/IBackofficeEventNotifierService"
import { assertSafeWebhookTargetUrl } from "@/lib/webhooks/ssrfUrlGuard"
import {
  buildWebhookSigningSecretPreview,
  decryptWebhookSigningSecret,
  encryptWebhookSigningSecret,
} from "@/lib/webhooks/webhookSigningSecurity"
import type {
  IBackofficeEventNotifierUseCase,
  SendTestBackofficeEventNotifierInput,
  UpdateBackofficeEventNotifierConfigInput,
} from "./IBackofficeEventNotifierUseCase"

const MAX_DELIVERY_ATTEMPTS = 5
const RETRY_DELAY_MINUTES = [1, 5, 15, 60]

function computeNextAttemptAt(attemptCount: number, saleOrigin: string): Date | null {
  if (saleOrigin === "test" || attemptCount >= MAX_DELIVERY_ATTEMPTS) {
    return null
  }
  const minutes = RETRY_DELAY_MINUTES[Math.min(attemptCount - 1, RETRY_DELAY_MINUTES.length - 1)] ?? 60
  return new Date(Date.now() + minutes * 60_000)
}

function serializeResponseBody(body: unknown): string | null {
  if (body === null || body === undefined) return null
  const text = typeof body === "string" ? body : JSON.stringify(body)
  return text.length > 2000 ? `${text.slice(0, 1999)}…` : text
}

function extractResponseErrorDetail(body: unknown): string | null {
  if (body === null || body === undefined) return null
  if (typeof body === "object" && !Array.isArray(body)) {
    const record = body as Record<string, unknown>
    if (typeof record.message === "string" && record.message.trim()) {
      return record.message.trim().slice(0, 240)
    }
    if (typeof record.error === "string" && record.error.trim()) {
      return record.error.trim().slice(0, 240)
    }
  }
  const text = typeof body === "string" ? body.trim() : JSON.stringify(body)
  if (!text) return null
  return text.length > 240 ? `${text.slice(0, 239)}…` : text
}

function formatDeliveryError(
  statusCode: number | null,
  errorMessage: string | null,
  responseBody: unknown
): string {
  const base = errorMessage ?? `HTTP ${statusCode ?? 0}`
  const detail = extractResponseErrorDetail(responseBody)
  if (!detail || base.includes(detail)) {
    return base
  }
  return `${base}: ${detail}`
}

function serializeDelivery(delivery: {
  id: string
  eventKey: string
  idempotencyKey: string
  saleOrigin: string
  status: string
  targetUrl: string
  payload: unknown
  attemptCount: number
  lastStatusCode: number | null
  lastResponseBody: string | null
  lastError: string | null
  nextAttemptAt: Date | null
  sentAt: Date | null
  createdAt: Date
}) {
  return {
    id: delivery.id,
    eventKey: delivery.eventKey,
    idempotencyKey: delivery.idempotencyKey,
    saleOrigin: delivery.saleOrigin,
    status: delivery.status,
    targetUrl: delivery.targetUrl,
    payload: delivery.payload,
    attemptCount: delivery.attemptCount,
    lastStatusCode: delivery.lastStatusCode,
    lastResponseBody: delivery.lastResponseBody,
    lastError: delivery.lastError,
    nextAttemptAt: delivery.nextAttemptAt?.toISOString() ?? null,
    sentAt: delivery.sentAt?.toISOString() ?? null,
    createdAt: delivery.createdAt.toISOString(),
  }
}

export class BackofficeEventNotifierUseCase implements IBackofficeEventNotifierUseCase {
  constructor(
    private readonly repository: IBackofficeEventNotifierRepository = backofficeEventNotifierRepository,
    private readonly service: IBackofficeEventNotifierService = new BackofficeEventNotifierService(
      new WebhookHttpDeliveryService()
    )
  ) {}

  async getOverview(): Promise<Output> {
    try {
      const [config, deliveries] = await Promise.all([
        this.repository.findConfigByEventKey(PURCHASE_CONFIRMED_EVENT_KEY),
        this.repository.listDeliveries(PURCHASE_CONFIRMED_EVENT_KEY, 25),
      ])

      return new Output(true, [], [], {
        config: {
          eventKey: PURCHASE_CONFIRMED_EVENT_KEY,
          isEnabled: config?.isEnabled ?? false,
          webhookUrl: config?.webhookUrl ?? "",
          hasSigningSecret: Boolean(config?.signingSecretCipher),
          signingSecretPreview: config?.signingSecretPreview ?? null,
          bodyTemplate: config?.bodyTemplate ?? this.service.getDefaultBodyTemplate(),
          updatedAt: config?.updatedAt.toISOString() ?? null,
        },
        defaultBodyTemplate: this.service.getDefaultBodyTemplate(),
        discordBodyTemplate: this.service.getDiscordBodyTemplate(),
        variables: this.service.getAvailableVariables(),
        deliveries: deliveries.map(serializeDelivery),
      })
    } catch (error) {
      console.error("[BackofficeEventNotifierUseCase][getOverview]", error)
      return new Output(false, [], ["Erro ao carregar configuração do notificador"], null)
    }
  }

  async updateConfig(input: UpdateBackofficeEventNotifierConfigInput): Promise<Output> {
    try {
      const normalizedUrl = input.webhookUrl?.trim() || null
      if (input.isEnabled && !normalizedUrl) {
        return new Output(false, [], ["Informe a URL do webhook para ativar o notificador"], null)
      }

      if (normalizedUrl) {
        const guard = assertSafeWebhookTargetUrl(normalizedUrl)
        if (!guard.ok) {
          return new Output(false, [], [guard.reason], null)
        }
      }

      const rendered = this.service.renderBodyTemplate(
        input.bodyTemplate,
        this.service.getSamplePayloadInput()
      )
      if (!rendered.ok) {
        return new Output(false, [], [rendered.error], null)
      }

      let signingSecretCipher: string | null | undefined = undefined
      let signingSecretPreview: string | null | undefined = undefined

      if (input.clearSigningSecret) {
        signingSecretCipher = null
        signingSecretPreview = null
      } else if (input.signingSecret?.trim()) {
        const plainSecret = input.signingSecret.trim()
        const encrypted = encryptWebhookSigningSecret(plainSecret)
        if (!encrypted) {
          return new Output(
            false,
            [],
            ["Não foi possível cifrar o segredo de assinatura no ambiente atual"],
            null
          )
        }
        signingSecretCipher = encrypted
        signingSecretPreview = buildWebhookSigningSecretPreview(plainSecret)
      }

      const saved = await this.repository.upsertConfig({
        eventKey: PURCHASE_CONFIRMED_EVENT_KEY,
        isEnabled: input.isEnabled,
        webhookUrl: normalizedUrl,
        signingSecretCipher,
        signingSecretPreview,
        bodyTemplate: input.bodyTemplate.trim(),
        updatedByBackofficeUserId: input.updatedByBackofficeUserId,
      })

      return new Output(true, ["Configuração do notificador salva"], [], {
        eventKey: saved.eventKey,
        isEnabled: saved.isEnabled,
        webhookUrl: saved.webhookUrl ?? "",
        hasSigningSecret: Boolean(saved.signingSecretCipher),
        signingSecretPreview: saved.signingSecretPreview ?? null,
        bodyTemplate: saved.bodyTemplate,
        updatedAt: saved.updatedAt.toISOString(),
      })
    } catch (error) {
      console.error("[BackofficeEventNotifierUseCase][updateConfig]", error)
      return new Output(false, [], ["Erro ao salvar configuração do notificador"], null)
    }
  }

  async sendTest(input?: SendTestBackofficeEventNotifierInput): Promise<Output> {
    try {
      const savedConfig = await this.repository.findConfigByEventKey(PURCHASE_CONFIRMED_EVENT_KEY)
      const targetUrl = (input?.webhookUrl ?? savedConfig?.webhookUrl ?? "").trim()
      if (!targetUrl) {
        return new Output(false, [], ["Configure uma URL de webhook antes de testar"], null)
      }

      const guard = assertSafeWebhookTargetUrl(targetUrl)
      if (!guard.ok) {
        return new Output(false, [], [guard.reason], null)
      }

      const template = input?.bodyTemplate ?? savedConfig?.bodyTemplate ?? this.service.getDefaultBodyTemplate()
      const rendered = this.service.renderBodyTemplate(template, {
        ...this.service.getSamplePayloadInput(),
        confirmedAt: new Date(),
      })
      if (!rendered.ok) {
        return new Output(false, [], [rendered.error], null)
      }

      const signingSecret = input?.signingSecret?.trim()
        ? input.signingSecret.trim()
        : decryptWebhookSigningSecret(savedConfig?.signingSecretCipher)

      const { delivery } = await this.repository.createDeliveryIfAbsent({
        eventKey: PURCHASE_CONFIRMED_EVENT_KEY,
        idempotencyKey: `${PURCHASE_CONFIRMED_EVENT_KEY}:test:${randomUUID()}`,
        saleOrigin: "test",
        targetUrl,
        payload: rendered.payload as Prisma.InputJsonValue,
      })

      const result = await this.executeDelivery(
        delivery.id,
        delivery.targetUrl,
        delivery.payload,
        delivery.attemptCount,
        signingSecret,
        "test"
      )

      const updated = await this.repository.findDeliveryById(delivery.id)
      const serialized = updated ? serializeDelivery(updated) : null

      if (!result.ok) {
        return new Output(
          false,
          [],
          [result.error ?? `Webhook respondeu com HTTP ${result.statusCode ?? 0}`],
          {
            ok: false,
            statusCode: result.statusCode,
            responseBody: updated?.lastResponseBody ?? null,
            delivery: serialized,
          }
        )
      }

      return new Output(true, ["Webhook de teste enviado com sucesso"], [], {
        ok: true,
        statusCode: result.statusCode,
        responseBody: updated?.lastResponseBody ?? null,
        delivery: serialized,
      })
    } catch (error) {
      console.error("[BackofficeEventNotifierUseCase][sendTest]", error)
      return new Output(false, [], ["Erro ao enviar webhook de teste"], null)
    }
  }

  async notifyPurchaseConfirmed(input: PurchaseConfirmedEventInput): Promise<Output> {
    try {
      const config = await this.repository.findConfigByEventKey(PURCHASE_CONFIRMED_EVENT_KEY)
      if (!config || !config.isEnabled || !config.webhookUrl?.trim()) {
        return new Output(true, ["Notificador desabilitado ou sem URL"], [], { skipped: true })
      }

      const idempotencyKey = `${PURCHASE_CONFIRMED_EVENT_KEY}:${input.saleOrigin}:${input.paymentId}`
      const rendered = this.service.renderBodyTemplate(config.bodyTemplate, input)
      if (!rendered.ok) {
        console.error("[BackofficeEventNotifierUseCase][notifyPurchaseConfirmed] template inválido", {
          error: rendered.error,
          idempotencyKey,
        })
        return new Output(false, [], [rendered.error], null)
      }

      const { delivery, created } = await this.repository.createDeliveryIfAbsent({
        eventKey: PURCHASE_CONFIRMED_EVENT_KEY,
        idempotencyKey,
        saleOrigin: input.saleOrigin,
        targetUrl: config.webhookUrl.trim(),
        payload: rendered.payload as Prisma.InputJsonValue,
      })

      if (!created && delivery.status === "sent") {
        return new Output(true, ["Notificação já enviada anteriormente"], [], {
          deliveryId: delivery.id,
          deduped: true,
        })
      }

      const result = await this.executeDelivery(
        delivery.id,
        delivery.targetUrl,
        delivery.payload,
        delivery.attemptCount,
        decryptWebhookSigningSecret(config.signingSecretCipher),
        delivery.saleOrigin
      )

      return new Output(result.ok, result.ok ? ["Webhook enviado"] : [], result.ok ? [] : [result.error ?? "Falha no envio"], {
        deliveryId: delivery.id,
        statusCode: result.statusCode,
      })
    } catch (error) {
      console.error("[BackofficeEventNotifierUseCase][notifyPurchaseConfirmed]", error)
      return new Output(false, [], ["Erro ao notificar compra confirmada"], null)
    }
  }

  async retryDelivery(deliveryId: string): Promise<Output> {
    try {
      const delivery = await this.repository.findDeliveryById(deliveryId)
      if (!delivery) {
        return new Output(false, [], ["Entrega não encontrada"], null)
      }
      if (delivery.status === "sent") {
        return new Output(true, ["Entrega já foi concluída"], [], serializeDelivery(delivery))
      }

      const config = await this.repository.findConfigByEventKey(delivery.eventKey)
      const signingSecret = decryptWebhookSigningSecret(config?.signingSecretCipher)
      const targetUrl = config?.webhookUrl?.trim() || delivery.targetUrl

      const result = await this.executeDelivery(
        delivery.id,
        targetUrl,
        delivery.payload,
        delivery.attemptCount,
        signingSecret,
        delivery.saleOrigin
      )

      const updated = await this.repository.findDeliveryById(delivery.id)
      return new Output(
        result.ok,
        result.ok ? ["Webhook reenviado com sucesso"] : [],
        result.ok ? [] : [result.error ?? "Falha ao reenviar webhook"],
        updated ? serializeDelivery(updated) : null
      )
    } catch (error) {
      console.error("[BackofficeEventNotifierUseCase][retryDelivery]", error)
      return new Output(false, [], ["Erro ao reenviar entrega"], null)
    }
  }

  async dispatchPending(limit = 25): Promise<Output> {
    try {
      const config = await this.repository.findConfigByEventKey(PURCHASE_CONFIRMED_EVENT_KEY)
      const signingSecret = decryptWebhookSigningSecret(config?.signingSecretCipher)
      const pending = await this.repository.listPendingDeliveries(limit)

      let sent = 0
      let failed = 0

      for (const delivery of pending) {
        const result = await this.executeDelivery(
          delivery.id,
          config?.webhookUrl?.trim() || delivery.targetUrl,
          delivery.payload,
          delivery.attemptCount,
          signingSecret,
          delivery.saleOrigin
        )
        if (result.ok) {
          sent += 1
        } else {
          failed += 1
        }
      }

      return new Output(true, [], [], { processed: pending.length, sent, failed })
    } catch (error) {
      console.error("[BackofficeEventNotifierUseCase][dispatchPending]", error)
      return new Output(false, [], ["Erro ao processar entregas pendentes"], null)
    }
  }

  private async executeDelivery(
    deliveryId: string,
    targetUrl: string,
    payload: unknown,
    currentAttempts: number,
    signingSecret: string | null,
    saleOrigin: string
  ): Promise<{ ok: boolean; statusCode: number | null; error: string | null }> {
    const claimed = await this.repository.claimDeliveryForProcessing(deliveryId)
    if (!claimed) {
      return {
        ok: false,
        statusCode: null,
        error: "Entrega já está em processamento; aguarde alguns instantes",
      }
    }

    const attemptCount = currentAttempts + 1
    const result = await this.service.deliverWebhook({
      targetUrl,
      payload,
      signingSecret,
    })

    if (result.ok) {
      await this.repository.markDeliveryResult({
        deliveryId,
        status: "sent",
        attemptCount,
        lastStatusCode: result.statusCode,
        lastResponseBody: serializeResponseBody(result.responseBody),
        lastError: null,
        nextAttemptAt: null,
        sentAt: new Date(),
      })
      return { ok: true, statusCode: result.statusCode, error: null }
    }

    const errorMessage = formatDeliveryError(
      result.statusCode,
      result.errorMessage,
      result.responseBody
    )
    await this.repository.markDeliveryResult({
      deliveryId,
      status: "failed",
      attemptCount,
      lastStatusCode: result.statusCode,
      lastResponseBody: serializeResponseBody(result.responseBody),
      lastError: errorMessage,
      nextAttemptAt: computeNextAttemptAt(attemptCount, saleOrigin),
      sentAt: null,
    })
    return { ok: false, statusCode: result.statusCode, error: errorMessage }
  }
}

export const backofficeEventNotifierUseCase = new BackofficeEventNotifierUseCase(
  backofficeEventNotifierRepository,
  new BackofficeEventNotifierService(new WebhookHttpDeliveryService())
)
