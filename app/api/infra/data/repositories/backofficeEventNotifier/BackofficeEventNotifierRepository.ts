import { Prisma } from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"
import type {
  CreateBackofficeEventNotifierDeliveryInput,
  IBackofficeEventNotifierRepository,
  MarkDeliveryAttemptResultInput,
  UpsertBackofficeEventNotifierConfigInput,
} from "./IBackofficeEventNotifierRepository"

const PROCESSING_LEASE_MS = 5 * 60_000

export class BackofficeEventNotifierRepository implements IBackofficeEventNotifierRepository {
  async findConfigByEventKey(eventKey: string) {
    return prisma.backofficeEventNotifierConfig.findUnique({
      where: { eventKey },
    })
  }

  async upsertConfig(input: UpsertBackofficeEventNotifierConfigInput) {
    return prisma.backofficeEventNotifierConfig.upsert({
      where: { eventKey: input.eventKey },
      create: {
        eventKey: input.eventKey,
        isEnabled: input.isEnabled,
        webhookUrl: input.webhookUrl,
        signingSecretCipher: input.signingSecretCipher ?? null,
        signingSecretPreview: input.signingSecretPreview ?? null,
        bodyTemplate: input.bodyTemplate,
        updatedByBackofficeUserId: input.updatedByBackofficeUserId,
      },
      update: {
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

  async claimDeliveryForProcessing(id: string): Promise<boolean> {
    const staleBefore = new Date(Date.now() - PROCESSING_LEASE_MS)
    const result = await prisma.backofficeEventNotifierDelivery.updateMany({
      where: {
        id,
        OR: [
          { status: { in: ["pending", "failed"] } },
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

  async listDeliveries(eventKey: string, limit: number) {
    return prisma.backofficeEventNotifierDelivery.findMany({
      where: { eventKey },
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
