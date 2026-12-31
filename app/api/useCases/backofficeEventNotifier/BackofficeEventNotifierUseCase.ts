import { randomUUID } from "node:crypto"
import type { BackofficeEventNotifierConfig, Prisma } from "@prisma/client"
import { Output } from "@/lib/output"
import type { IBackofficeEventNotifierRepository } from "@/app/api/infra/data/repositories/backofficeEventNotifier/IBackofficeEventNotifierRepository"
import { backofficeEventNotifierRepository } from "@/app/api/infra/data/repositories/backofficeEventNotifier/BackofficeEventNotifierRepository"
import { BackofficeEventNotifierService } from "@/app/api/services/backofficeEventNotifier/BackofficeEventNotifierService"
import { WebhookHttpDeliveryService } from "@/app/api/services/teamWebhook/WebhookHttpDeliveryService"
import {
  ADDON_PURCHASED_EVENT_KEY,
  CRITICAL_ERROR_EVENT_KEY,
  NEW_OPPORTUNITY_EVENT_KEY,
  PURCHASE_CONFIRMED_EVENT_KEY,
  STUDIO_SIGNUP_EVENT_KEY,
  WAITLIST_JOINED_EVENT_KEY,
  type AddonPurchasedEventInput,
  type BackofficeEventKey,
  type BackofficeEventPayloadByKey,
  type CriticalErrorEventInput,
  type IBackofficeEventNotifierService,
  type NewOpportunityEventInput,
  type PurchaseConfirmedEventInput,
  type StudioSignupEventInput,
  type WaitlistJoinedEventInput,
} from "@/app/api/services/backofficeEventNotifier/IBackofficeEventNotifierService"
import { assertSafeWebhookTargetUrl } from "@/lib/webhooks/ssrfUrlGuard"
import {
  buildWebhookSigningSecretPreview,
  decryptWebhookSigningSecret,
  encryptWebhookSigningSecret,
} from "@/lib/webhooks/webhookSigningSecurity"
import type {
  CreateBackofficeEventNotifierConfigUseCaseInput,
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

function serializeConfig(config: BackofficeEventNotifierConfig) {
  return {
    id: config.id,
    eventKey: config.eventKey,
    name: config.name,
    isEnabled: config.isEnabled,
    webhookUrl: config.webhookUrl ?? "",
    hasSigningSecret: Boolean(config.signingSecretCipher),
    signingSecretPreview: config.signingSecretPreview ?? null,
    bodyTemplate: config.bodyTemplate,
    updatedAt: config.updatedAt.toISOString(),
  }
}

function serializeDelivery(delivery: {
  id: string
  configId: string | null
  configName: string | null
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
    configId: delivery.configId,
    configName: delivery.configName,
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

  async getOverview(eventKey?: BackofficeEventKey | null): Promise<Output> {
    try {
      const [allConfigs, deliveries] = await Promise.all([
        this.repository.listAllConfigs(),
        this.repository.listDeliveries(eventKey ?? null, 50),
      ])

      const serializedConfigs = allConfigs.map(serializeConfig)
      const primaryPurchaseConfig =
        serializedConfigs.find((item) => item.eventKey === PURCHASE_CONFIRMED_EVENT_KEY) ?? {
          id: null,
          eventKey: PURCHASE_CONFIRMED_EVENT_KEY,
          name: "Webhook principal",
          isEnabled: false,
          webhookUrl: "",
          hasSigningSecret: false,
          signingSecretPreview: null,
          bodyTemplate: this.service.getDefaultBodyTemplate(PURCHASE_CONFIRMED_EVENT_KEY),
          updatedAt: null,
        }

      return new Output(true, [], [], {
        events: this.service.getEventCatalog(),
        configs: serializedConfigs,
        config: primaryPurchaseConfig,
        defaultBodyTemplate: this.service.getDefaultBodyTemplate(PURCHASE_CONFIRMED_EVENT_KEY),
        discordBodyTemplate: this.service.getDiscordBodyTemplate(PURCHASE_CONFIRMED_EVENT_KEY),
        variables: this.service.getAvailableVariables(PURCHASE_CONFIRMED_EVENT_KEY),
        deliveries: deliveries.map(serializeDelivery),
      })
    } catch (error) {
      console.error("[BackofficeEventNotifierUseCase][getOverview]", error)
      return new Output(false, [], ["Erro ao carregar configuração da central de notificações"], null)
    }
  }

  async createConfig(input: CreateBackofficeEventNotifierConfigUseCaseInput): Promise<Output> {
    try {
      const validation = this.validateAndPrepareConfig({
        eventKey: input.eventKey,
        name: input.name,
        isEnabled: input.isEnabled,
        webhookUrl: input.webhookUrl,
        bodyTemplate: input.bodyTemplate,
        signingSecret: input.signingSecret,
      })
      if (!validation.ok) {
        return new Output(false, [], [validation.error], null)
      }

      const created = await this.repository.createConfig({
        eventKey: input.eventKey,
        name: validation.name,
        isEnabled: input.isEnabled,
        webhookUrl: validation.normalizedUrl,
        signingSecretCipher: validation.signingSecretCipher,
        signingSecretPreview: validation.signingSecretPreview,
        bodyTemplate: input.bodyTemplate.trim(),
        updatedByBackofficeUserId: input.updatedByBackofficeUserId,
      })

      return new Output(true, ["Webhook adicionado à central"], [], serializeConfig(created))
    } catch (error) {
      console.error("[BackofficeEventNotifierUseCase][createConfig]", error)
      return new Output(false, [], ["Erro ao criar webhook da central"], null)
    }
  }

  async updateConfig(input: UpdateBackofficeEventNotifierConfigInput): Promise<Output> {
    try {
      const existing = input.id
        ? await this.repository.findConfigById(input.id)
        : await this.repository.findConfigByEventKey(input.eventKey ?? PURCHASE_CONFIRMED_EVENT_KEY)

      const eventKey: BackofficeEventKey =
        existing && this.service.isSupportedEventKey(existing.eventKey)
          ? existing.eventKey
          : input.eventKey ?? PURCHASE_CONFIRMED_EVENT_KEY

      const validation = this.validateAndPrepareConfig({
        eventKey,
        name: input.name ?? existing?.name ?? "Webhook principal",
        isEnabled: input.isEnabled,
        webhookUrl: input.webhookUrl,
        bodyTemplate: input.bodyTemplate,
        signingSecret: input.signingSecret,
        clearSigningSecret: input.clearSigningSecret,
      })
      if (!validation.ok) {
        return new Output(false, [], [validation.error], null)
      }

      if (!existing) {
        const created = await this.repository.createConfig({
          eventKey,
          name: validation.name,
          isEnabled: input.isEnabled,
          webhookUrl: validation.normalizedUrl,
          signingSecretCipher: validation.signingSecretCipher,
          signingSecretPreview: validation.signingSecretPreview,
          bodyTemplate: input.bodyTemplate.trim(),
          updatedByBackofficeUserId: input.updatedByBackofficeUserId,
        })
        return new Output(true, ["Configuração do notificador salva"], [], serializeConfig(created))
      }

      const saved = await this.repository.updateConfig({
        id: existing.id,
        name: validation.name,
        isEnabled: input.isEnabled,
        webhookUrl: validation.normalizedUrl,
        signingSecretCipher: validation.signingSecretCipher,
        signingSecretPreview: validation.signingSecretPreview,
        bodyTemplate: input.bodyTemplate.trim(),
        updatedByBackofficeUserId: input.updatedByBackofficeUserId,
      })

      return new Output(true, ["Configuração do notificador salva"], [], serializeConfig(saved))
    } catch (error) {
      console.error("[BackofficeEventNotifierUseCase][updateConfig]", error)
      return new Output(false, [], ["Erro ao salvar configuração do notificador"], null)
    }
  }

  async deleteConfig(id: string): Promise<Output> {
    try {
      const existing = await this.repository.findConfigById(id)
      if (!existing) {
        return new Output(false, [], ["Webhook não encontrado"], null)
      }
      await this.repository.deleteConfig(id)
      return new Output(true, ["Webhook removido com sucesso"], [], { id })
    } catch (error) {
      console.error("[BackofficeEventNotifierUseCase][deleteConfig]", error)
      return new Output(false, [], ["Erro ao remover webhook"], null)
    }
  }

  async sendTest(input?: SendTestBackofficeEventNotifierInput): Promise<Output> {
    try {
      const savedConfig = input?.configId
        ? await this.repository.findConfigById(input.configId)
        : await this.repository.findConfigByEventKey(input?.eventKey ?? PURCHASE_CONFIRMED_EVENT_KEY)

      const eventKey: BackofficeEventKey =
        input?.eventKey && this.service.isSupportedEventKey(input.eventKey)
          ? input.eventKey
          : savedConfig && this.service.isSupportedEventKey(savedConfig.eventKey)
            ? savedConfig.eventKey
            : PURCHASE_CONFIRMED_EVENT_KEY

      const targetUrl = (input?.webhookUrl ?? savedConfig?.webhookUrl ?? "").trim()
      if (!targetUrl) {
        return new Output(false, [], ["Configure uma URL de webhook antes de testar"], null)
      }

      const guard = assertSafeWebhookTargetUrl(targetUrl)
      if (!guard.ok) {
        return new Output(false, [], [guard.reason], null)
      }

      const template =
        input?.bodyTemplate ??
        savedConfig?.bodyTemplate ??
        this.service.getDefaultBodyTemplate(eventKey)

      const sampleInput = this.buildSampleInputWithNow(eventKey)
      const rendered = this.service.renderEventBodyTemplate(eventKey, template, sampleInput)
      if (!rendered.ok) {
        return new Output(false, [], [rendered.error], null)
      }

      const signingSecret = input?.signingSecret?.trim()
        ? input.signingSecret.trim()
        : decryptWebhookSigningSecret(savedConfig?.signingSecretCipher)

      const configName = (input?.configName ?? savedConfig?.name ?? "").trim() || "Teste manual"

      const { delivery } = await this.repository.createDeliveryIfAbsent({
        configId: savedConfig?.id ?? null,
        configName,
        eventKey,
        idempotencyKey: `${eventKey}:test:${randomUUID()}`,
        saleOrigin: "test",
        targetUrl,
        payload: rendered.payload as Prisma.InputJsonValue,
      })

      const result = await this.executeDelivery({
        deliveryId: delivery.id,
        targetUrl: delivery.targetUrl,
        payload: delivery.payload,
        currentAttempts: delivery.attemptCount,
        signingSecret,
        saleOrigin: "test",
      })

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
    return this.dispatchEventToConfigs({
      eventKey: PURCHASE_CONFIRMED_EVENT_KEY,
      idempotencySuffix: `${input.saleOrigin}:${input.paymentId}`,
      originCode: input.saleOrigin,
      payloadInput: input,
      emptyMessage: "Notificador desabilitado ou sem URL",
    })
  }

  async notifyNewOpportunity(input: NewOpportunityEventInput): Promise<Output> {
    return this.dispatchEventToConfigs({
      eventKey: NEW_OPPORTUNITY_EVENT_KEY,
      idempotencySuffix: `${input.origin}:${input.leadId}`,
      originCode: input.origin,
      payloadInput: input,
      emptyMessage: "Nenhum webhook ativo para Nova oportunidade",
    })
  }

  async notifyStudioSignup(input: StudioSignupEventInput): Promise<Output> {
    return this.dispatchEventToConfigs({
      eventKey: STUDIO_SIGNUP_EVENT_KEY,
      idempotencySuffix: input.profileId,
      originCode: input.role,
      payloadInput: input,
      emptyMessage: "Nenhum webhook ativo para Novos cadastros",
    })
  }

  async notifyCriticalError(input: CriticalErrorEventInput): Promise<Output> {
    return this.dispatchEventToConfigs({
      eventKey: CRITICAL_ERROR_EVENT_KEY,
      idempotencySuffix: `${input.category}:${input.referenceId}`,
      originCode: input.category,
      payloadInput: input,
      emptyMessage: "Nenhum webhook ativo para Erros críticos",
    })
  }

  async notifyWaitlistJoined(input: WaitlistJoinedEventInput): Promise<Output> {
    return this.dispatchEventToConfigs({
      eventKey: WAITLIST_JOINED_EVENT_KEY,
      idempotencySuffix: input.waitlistEntryId,
      originCode: input.featureSlug,
      payloadInput: input,
      emptyMessage: "Nenhum webhook ativo para Lista de espera",
    })
  }

  async notifyAddonPurchased(input: AddonPurchasedEventInput): Promise<Output> {
    return this.dispatchEventToConfigs({
      eventKey: ADDON_PURCHASED_EVENT_KEY,
      idempotencySuffix: `${input.saleOrigin}:${input.paymentId}`,
      originCode: input.saleOrigin,
      payloadInput: input,
      emptyMessage: "Nenhum webhook ativo para Compras adicionais",
    })
  }

  async retryDelivery(deliveryId: string): Promise<Output> {
    try {
      const delivery = await this.repository.findDeliveryById(deliveryId)
      if (!delivery) {
        return new Output(false, [], ["Entrega não encontrada"], null)
      }

      const config = delivery.configId
        ? await this.repository.findConfigById(delivery.configId)
        : await this.repository.findConfigByEventKey(delivery.eventKey)
      const signingSecret = decryptWebhookSigningSecret(config?.signingSecretCipher)
      const targetUrl = config?.webhookUrl?.trim() || delivery.targetUrl

      const result = await this.executeDelivery({
        deliveryId: delivery.id,
        targetUrl,
        payload: delivery.payload,
        currentAttempts: delivery.attemptCount,
        signingSecret,
        saleOrigin: delivery.saleOrigin,
        allowSent: true,
      })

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
      const pending = await this.repository.listPendingDeliveries(limit)
      const configCache = new Map<string, BackofficeEventNotifierConfig | null>()

      let sent = 0
      let failed = 0

      for (const delivery of pending) {
        const cacheKey = delivery.configId ?? `event:${delivery.eventKey}`
        if (!configCache.has(cacheKey)) {
          const cfg = delivery.configId
            ? await this.repository.findConfigById(delivery.configId)
            : await this.repository.findConfigByEventKey(delivery.eventKey)
          configCache.set(cacheKey, cfg)
        }
        const config = configCache.get(cacheKey) ?? null
        const signingSecret = decryptWebhookSigningSecret(config?.signingSecretCipher)

        const result = await this.executeDelivery({
          deliveryId: delivery.id,
          targetUrl: config?.webhookUrl?.trim() || delivery.targetUrl,
          payload: delivery.payload,
          currentAttempts: delivery.attemptCount,
          signingSecret,
          saleOrigin: delivery.saleOrigin,
        })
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

  private validateAndPrepareConfig(args: {
    eventKey: BackofficeEventKey
    name: string
    isEnabled: boolean
    webhookUrl: string | null
    bodyTemplate: string
    signingSecret?: string
    clearSigningSecret?: boolean
  }):
    | {
        ok: true
        name: string
        normalizedUrl: string | null
        signingSecretCipher: string | null | undefined
        signingSecretPreview: string | null | undefined
      }
    | { ok: false; error: string } {
    const normalizedName = args.name.trim() || "Webhook principal"
    const normalizedUrl = args.webhookUrl?.trim() || null
    if (args.isEnabled && !normalizedUrl) {
      return { ok: false, error: "Informe a URL do webhook para ativar o notificador" }
    }

    if (normalizedUrl) {
      const guard = assertSafeWebhookTargetUrl(normalizedUrl)
      if (!guard.ok) {
        return { ok: false, error: guard.reason }
      }
    }

    const rendered = this.service.renderEventBodyTemplate(
      args.eventKey,
      args.bodyTemplate,
      this.service.getSamplePayloadInput(args.eventKey)
    )
    if (!rendered.ok) {
      return { ok: false, error: rendered.error }
    }

    let signingSecretCipher: string | null | undefined = undefined
    let signingSecretPreview: string | null | undefined = undefined

    if (args.clearSigningSecret) {
      signingSecretCipher = null
      signingSecretPreview = null
    } else if (args.signingSecret?.trim()) {
      const plainSecret = args.signingSecret.trim()
      const encrypted = encryptWebhookSigningSecret(plainSecret)
      if (!encrypted) {
        return {
          ok: false,
          error: "Não foi possível cifrar o segredo de assinatura no ambiente atual",
        }
      }
      signingSecretCipher = encrypted
      signingSecretPreview = buildWebhookSigningSecretPreview(plainSecret)
    }

    return {
      ok: true,
      name: normalizedName,
      normalizedUrl,
      signingSecretCipher,
      signingSecretPreview,
    }
  }

  private buildSampleInputWithNow<K extends BackofficeEventKey>(
    eventKey: K
  ): BackofficeEventPayloadByKey[K] {
    const sample = this.service.getSamplePayloadInput(eventKey)
    const now = new Date()
    if (eventKey === PURCHASE_CONFIRMED_EVENT_KEY) {
      return { ...(sample as PurchaseConfirmedEventInput), confirmedAt: now } as BackofficeEventPayloadByKey[K]
    }
    if (eventKey === ADDON_PURCHASED_EVENT_KEY) {
      return { ...(sample as AddonPurchasedEventInput), confirmedAt: now } as BackofficeEventPayloadByKey[K]
    }
    if (eventKey === CRITICAL_ERROR_EVENT_KEY) {
      return { ...(sample as CriticalErrorEventInput), occurredAt: now } as BackofficeEventPayloadByKey[K]
    }
    return { ...sample, createdAt: now } as BackofficeEventPayloadByKey[K]
  }

  private async dispatchEventToConfigs<K extends BackofficeEventKey>(args: {
    eventKey: K
    idempotencySuffix: string
    originCode: string
    payloadInput: BackofficeEventPayloadByKey[K]
    emptyMessage: string
  }): Promise<Output> {
    try {
      const configs = await this.repository.listEnabledConfigsByEventKey(args.eventKey)
      const activeConfigs = configs.filter((cfg) => Boolean(cfg.webhookUrl?.trim()))

      if (activeConfigs.length === 0) {
        return new Output(true, [args.emptyMessage], [], { skipped: true })
      }

      const results = await Promise.all(
        activeConfigs.map(async (config) => {
          const idempotencyKey = `${args.eventKey}:${config.id}:${args.idempotencySuffix}`
          const rendered = this.service.renderEventBodyTemplate(
            args.eventKey,
            config.bodyTemplate,
            args.payloadInput
          )
          if (!rendered.ok) {
            console.error("[BackofficeEventNotifierUseCase][dispatchEvent] template inválido", {
              error: rendered.error,
              idempotencyKey,
            })
            return { ok: false, deliveryId: null, statusCode: null, error: rendered.error, deduped: false }
          }

          const { delivery, created } = await this.repository.createDeliveryIfAbsent({
            configId: config.id,
            configName: config.name,
            eventKey: args.eventKey,
            idempotencyKey,
            saleOrigin: args.originCode,
            targetUrl: config.webhookUrl!.trim(),
            payload: rendered.payload as Prisma.InputJsonValue,
          })

          if (!created && delivery.status === "sent") {
            return { ok: true, deliveryId: delivery.id, statusCode: delivery.lastStatusCode, error: null, deduped: true }
          }

          const result = await this.executeDelivery({
            deliveryId: delivery.id,
            targetUrl: delivery.targetUrl,
            payload: delivery.payload,
            currentAttempts: delivery.attemptCount,
            signingSecret: decryptWebhookSigningSecret(config.signingSecretCipher),
            saleOrigin: delivery.saleOrigin,
          })

          return {
            ok: result.ok,
            deliveryId: delivery.id,
            statusCode: result.statusCode,
            error: result.error,
            deduped: false,
          }
        })
      )

      const allOk = results.every((r) => r.ok)
      const firstResult = results[0]
      const firstError = results.find((r) => !r.ok)?.error ?? "Falha no envio"

      return new Output(
        allOk,
        allOk ? ["Webhook enviado"] : [],
        allOk ? [] : [firstError],
        results.length === 1 && firstResult
          ? {
              deliveryId: firstResult.deliveryId,
              statusCode: firstResult.statusCode,
              ...(firstResult.deduped ? { deduped: true } : {}),
            }
          : { deliveries: results }
      )
    } catch (error) {
      console.error("[BackofficeEventNotifierUseCase][dispatchEventToConfigs]", {
        eventKey: args.eventKey,
        error,
      })
      return new Output(false, [], ["Erro ao notificar evento do backoffice"], null)
    }
  }

  private async executeDelivery(args: {
    deliveryId: string
    targetUrl: string
    payload: unknown
    currentAttempts: number
    signingSecret: string | null
    saleOrigin: string
    allowSent?: boolean
  }): Promise<{ ok: boolean; statusCode: number | null; error: string | null }> {
    const { deliveryId, targetUrl, payload, currentAttempts, signingSecret, saleOrigin, allowSent } = args
    const claimed = await this.repository.claimDeliveryForProcessing(
      deliveryId,
      allowSent ? { allowSent } : undefined
    )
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
