import type { BackofficePayment } from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"
import type { AsaasAccountId } from "@/lib/asaas"
import type { ExternalPaymentRecord } from "@/lib/billing/external-payment"
import { PAYMENT_PROVIDER_OWNER_TYPES } from "@/lib/payment-provider/owner-types"
import type {
  BackofficePaymentProviderAttempt,
  IBackofficePaymentRepository,
  CreateBackofficePaymentInput,
  UpdateBackofficePaymentExtra,
} from "./IBackofficePaymentRepository"

export class BackofficePaymentRepository implements IBackofficePaymentRepository {
  async create(data: CreateBackofficePaymentInput): Promise<BackofficePayment> {
    return prisma.backofficePayment.create({
      data: {
        id: data.id,
        clientId: data.clientId,
        billingType: data.billingType ?? "PIX",
        amount: data.amount,
        dueDate: data.dueDate,
        description: data.description,
        asaasPaymentId: data.asaasPaymentId,
        provider: data.provider,
        ...(data.status ? { status: data.status } : {}),
        invoiceUrl: data.invoiceUrl,
        pixQrCode: data.pixQrCode,
        pixPayload: data.pixPayload,
        createdByProfileId: data.createdByProfileId,
        // E4/E5 de [[10 — Fundações Multi-conta — Backend]] (C33): só a cobrança legada com id
        // Asaas nasce na conta primary, porque o lookup do webhook legado filtra por conta.
        // Cobrança de qualquer outro provedor não tem id Asaas e fica no default.
        ...(data.asaasPaymentId ? { asaasAccount: "primary" as const } : {}),
      },
    })
  }

  async findMany(params?: { clientId?: string; status?: string }): Promise<BackofficePayment[]> {
    return prisma.backofficePayment.findMany({
      where: {
        ...(params?.clientId ? { clientId: params.clientId } : {}),
        ...(params?.status ? { status: params.status } : {}),
      },
      orderBy: { createdAt: "desc" },
    })
  }

  async findById(id: string): Promise<BackofficePayment | null> {
    return prisma.backofficePayment.findUnique({ where: { id } })
  }

  async findByAsaasPaymentId(
    asaasPaymentId: string,
    account: AsaasAccountId
  ): Promise<BackofficePayment | null> {
    return prisma.backofficePayment.findFirst({ where: { asaasPaymentId, asaasAccount: account } })
  }

  async updateStatus(
    id: string,
    status: string,
    extra?: UpdateBackofficePaymentExtra
  ): Promise<BackofficePayment> {
    return prisma.backofficePayment.update({
      where: { id },
      data: {
        status,
        ...(extra?.invoiceUrl !== undefined ? { invoiceUrl: extra.invoiceUrl } : {}),
        ...(extra?.pixQrCode !== undefined ? { pixQrCode: extra.pixQrCode } : {}),
        ...(extra?.pixPayload !== undefined ? { pixPayload: extra.pixPayload } : {}),
      },
    })
  }

  async recordExternalPayment(id: string, externalPayment: ExternalPaymentRecord): Promise<boolean> {
    const { count } = await prisma.backofficePayment.updateMany({
      where: { id, status: { in: ["PENDING", "OVERDUE"] } },
      data: { externalPayment },
    })
    return count > 0
  }

  async findLatestProviderAttempt(id: string): Promise<BackofficePaymentProviderAttempt | null> {
    const attempt = await prisma.paymentProviderAttempt.findFirst({
      where: {
        session: { ownerType: PAYMENT_PROVIDER_OWNER_TYPES.BACKOFFICE_PAYMENT, ownerId: id },
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        providerKey: true,
        environment: true,
        externalAccountContext: true,
        externalId: true,
        status: true,
        paymentInstructions: true,
        session: { select: { ownerType: true, ownerId: true } },
      },
    })
    if (!attempt) return null
    return {
      id: attempt.id,
      ownerType: attempt.session.ownerType,
      ownerId: attempt.session.ownerId,
      provider: attempt.providerKey,
      environment: attempt.environment as BackofficePaymentProviderAttempt["environment"],
      externalAccountContext: attempt.externalAccountContext,
      externalId: attempt.externalId,
      status: attempt.status,
      paymentInstructions: attempt.paymentInstructions,
    }
  }
}
