import { Prisma, type BackofficeEventNotifierDeliveryStatus } from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"
import type {
  CreateBackofficeEventNotifierConfigInput,
  CreateBackofficeEventNotifierDeliveryInput,
  IBackofficeEventNotifierRepository,
  MarkDeliveryAttemptResultInput,
  UpdateBackofficeEventNotifierConfigRecordInput,
} from "./IBackofficeEventNotifierRepository"

const PROCESSING_LEASE_MS = 5 * 60_000

export class BackofficeEventNotifierRepository implements IBackofficeEventNotifierRepository {
  async findConfigById(id: string) {
    return prisma.backofficeEventNotifierConfig.findUnique({
      where: { id },
    })
  }

  async findConfigByEventKey(eventKey: string) {
    return prisma.backofficeEventNotifierConfig.findFirst({
      where: { eventKey },
      orderBy: { createdAt: "asc" },
    })
  }

  async listConfigsByEventKey(eventKey: string) {
    return prisma.backofficeEventNotifierConfig.findMany({
      where: { eventKey },
      orderBy: { createdAt: "asc" },
    })
  }

  async listEnabledConfigsByEventKey(eventKey: string) {
    return prisma.backofficeEventNotifierConfig.findMany({
      where: {
        eventKey,
        isEnabled: true,
        webhookUrl: { not: null },
      },
      orderBy: { createdAt: "asc" },
    })
  }

  async listAllConfigs() {
    return prisma.backofficeEventNotifierConfig.findMany({
      orderBy: [{ eventKey: "asc" }, { createdAt: "asc" }],
    })
  }

  async createConfig(input: CreateBackofficeEventNotifierConfigInput) {
    return prisma.backofficeEventNotifierConfig.create({
      data: {
        eventKey: input.eventKey,
        name: input.name,
        isEnabled: input.isEnabled,
        webhookUrl: input.webhookUrl,
        signingSecretCipher: input.signingSecretCipher ?? null,
        signingSecretPreview: input.signingSecretPreview ?? null,
        bodyTemplate: input.bodyTemplate,
        updatedByBackofficeUserId: input.updatedByBackofficeUserId,
      },
    })
  }

  async updateConfig(input: UpdateBackofficeEventNotifierConfigRecordInput) {
    return prisma.backofficeEventNotifierConfig.update({
      where: { id: input.id },
      data: {
        name: input.name,
        isEnabled: input.isEnabled,
        webhookUrl: input.webhookUrl,
        ...(input.signingSecretCipher !== undefined
          ? { signingSecretCipher: input.signingSecretCipher }
          : {}),
        ...(input.signingSecretPreview !== undefined
          ? { signingSecretPreview: input.signingSecretPreview }
          : {}),
        bodyTemplate: input.bodyTemplate,
        updatedByBackofficeUserId: input.updatedByBackofficeUserId,
      },
    })
  }

  async deleteConfig(id: string) {
    await prisma.backofficeEventNotifierConfig.delete({
      where: { id },
    })
  }

  async findDeliveryById(id: string) {
    return prisma.backofficeEventNotifierDelivery.findUnique({
      where: { id },
    })
  }

  async findDeliveryByIdempotencyKey(idempotencyKey: string) {
    return prisma.backofficeEventNotifierDelivery.findUnique({
      where: { idempotencyKey },
    })
  }

  async createDeliveryIfAbsent(input: CreateBackofficeEventNotifierDeliveryInput) {
    try {
      const delivery = await prisma.backofficeEventNotifierDelivery.create({
        data: {
          configId: input.configId ?? null,
          configName: input.configName ?? null,
          eventKey: input.eventKey,
          idempotencyKey: input.idempotencyKey,
          saleOrigin: input.saleOrigin,
          status: "pending",
          targetUrl: input.targetUrl,
          payload: input.payload,
        },
      })
      return { delivery, created: true }
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const existing = await this.findDeliveryByIdempotencyKey(input.idempotencyKey)
        if (existing) {
          return { delivery: existing, created: false }
        }
      }
      throw error
    }
  }

  async claimDeliveryForProcessing(
    id: string,
    options?: { allowSent?: boolean }
  ): Promise<boolean> {
    const staleBefore = new Date(Date.now() - PROCESSING_LEASE_MS)
    const claimableStatuses: BackofficeEventNotifierDeliveryStatus[] = options?.allowSent
      ? ["pending", "failed", "sent"]
      : ["pending", "failed"]
    const result = await prisma.backofficeEventNotifierDelivery.updateMany({
      where: {
        id,
        OR: [
          { status: { in: claimableStatuses } },
          { status: "processing", updatedAt: { lte: staleBefore } },
        ],
      },
      data: {
        status: "processing",
      },
    })
    return result.count === 1
  }

  async markDeliveryResult(input: MarkDeliveryAttemptResultInput) {
    return prisma.backofficeEventNotifierDelivery.update({
      where: { id: input.deliveryId },
      data: {
        status: input.status,
        attemptCount: input.attemptCount,
        lastStatusCode: input.lastStatusCode,
        lastResponseBody: input.lastResponseBody,
        lastError: input.lastError,
        nextAttemptAt: input.nextAttemptAt,
        sentAt: input.sentAt,
      },
    })
  }

  async listDeliveries(eventKey: string | null, limit: number) {
    return prisma.backofficeEventNotifierDelivery.findMany({
      where: eventKey ? { eventKey } : undefined,
      orderBy: { createdAt: "desc" },
      take: limit,
    })
  }

  async listPendingDeliveries(limit: number) {
    const now = new Date()
    const staleBefore = new Date(now.getTime() - PROCESSING_LEASE_MS)
    return prisma.backofficeEventNotifierDelivery.findMany({
      where: {
        OR: [
          { status: "pending" },
          {
            status: "failed",
            nextAttemptAt: { lte: now },
          },
          {
            status: "processing",
            updatedAt: { lte: staleBefore },
          },
        ],
      },
      orderBy: { createdAt: "asc" },
      take: limit,
    })
  }
}

export const backofficeEventNotifierRepository = new BackofficeEventNotifierRepository()
