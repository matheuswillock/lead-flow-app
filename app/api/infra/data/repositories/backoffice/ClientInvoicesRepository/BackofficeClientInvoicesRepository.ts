import { prisma } from "@/app/api/infra/data/prisma"
import type {
  AdhesionInvoiceRow,
  AttemptOwner,
  IBackofficeClientInvoicesRepository,
  InvoiceEmailRow,
  PendingActionInvoiceRow,
  ProviderAttemptRow,
  PurchaseInvoiceRow,
  RenewalPaymentRow,
} from "./IBackofficeClientInvoicesRepository"

const BILLING_ACTION_TYPES = ["add_user", "add_member", "create_team"] as const

const localPaymentSelect = {
  id: true,
  amountCents: true,
  status: true,
  provider: true,
  providerAttemptId: true,
  providerExternalId: true,
  paymentInstructions: true,
  failureReason: true,
  confirmedAt: true,
  completedAt: true,
  createdAt: true,
} as const

function ownedBy(owners: readonly AttemptOwner[]) {
  return {
    session: { is: { OR: owners.map(({ tenantId, ownerType, ownerId }) => ({ tenantId, ownerType, ownerId })) } },
  }
}

export class BackofficeClientInvoicesRepository implements IBackofficeClientInvoicesRepository {
  async listAdhesions(profileId: string): Promise<AdhesionInvoiceRow[]> {
    const adhesions = await prisma.backofficeAdhesion.findMany({
      where: { createdProfileId: profileId },
      select: {
        id: true,
        status: true,
        totalAmount: true,
        installmentLedger: true,
        asaasPaymentId: true,
        paidAt: true,
        canceledAt: true,
        createdAt: true,
        product: { select: { name: true } },
        providerPayments: {
          select: { ...localPaymentSelect, ledgerInstallmentIndexes: true },
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: { createdAt: "desc" },
    })
    return adhesions.map(({ product, providerPayments, asaasPaymentId, totalAmount, ...adhesion }) => ({
      ...adhesion,
      productName: product?.name ?? null,
      totalAmount: Number(totalAmount),
      legacyChargeId: asaasPaymentId,
      payments: providerPayments,
    }))
  }

  listRenewals(accountId: string): Promise<RenewalPaymentRow[]> {
    return prisma.billingGracePayment.findMany({
      where: { accountId },
      select: { ...localPaymentSelect, accountId: true, teamId: true, cycle: true, externalPayment: true },
      orderBy: { createdAt: "asc" },
    })
  }

  async listPurchases(profileId: string): Promise<PurchaseInvoiceRow[]> {
    const purchases = await prisma.platformPurchase.findMany({
      where: { profileId },
      select: {
        id: true,
        profileId: true,
        teamId: true,
        productSlug: true,
        status: true,
        billingType: true,
        amount: true,
        description: true,
        metadata: true,
        asaasPaymentId: true,
        paidAt: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
    })
    return purchases.map(({ asaasPaymentId, amount, ...purchase }) => ({
      ...purchase,
      amount: Number(amount),
      legacyChargeId: asaasPaymentId,
    }))
  }

  listPendingActions(masterId: string): Promise<PendingActionInvoiceRow[]> {
    return prisma.pendingAction.findMany({
      where: { masterId, actionType: { in: [...BILLING_ACTION_TYPES] } },
      select: {
        id: true,
        masterId: true,
        actionType: true,
        status: true,
        paymentId: true,
        provider: true,
        payload: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: "desc" },
    })
  }

  async listProviderAttempts(owners: readonly AttemptOwner[]): Promise<ProviderAttemptRow[]> {
    if (owners.length === 0) return []
    const attempts = await prisma.paymentProviderAttempt.findMany({
      where: ownedBy(owners),
      select: {
        id: true,
        providerKey: true,
        environment: true,
        externalAccountContext: true,
        status: true,
        externalId: true,
        unknownReason: true,
        paymentInstructions: true,
        createdAt: true,
        updatedAt: true,
        session: { select: { ownerType: true, ownerId: true } },
      },
      orderBy: { createdAt: "asc" },
    })
    return attempts.map(({ providerKey, session, ...attempt }) => ({
      ...attempt,
      provider: providerKey,
      ownerType: session.ownerType,
      ownerId: session.ownerId,
    }))
  }

  listEmails(input: {
    readonly profileId: string
    readonly sourceIds: readonly string[]
    readonly limit: number
  }): Promise<InvoiceEmailRow[]> {
    if (input.sourceIds.length === 0) return Promise.resolve([])
    return prisma.backofficeEmailDispatch.findMany({
      where: { profileId: input.profileId, sourceId: { in: [...input.sourceIds] } },
      select: {
        id: true,
        recipientEmail: true,
        subject: true,
        status: true,
        errorMessage: true,
        sentAt: true,
        createdAt: true,
        events: { select: { id: true, type: true, occurredAt: true }, orderBy: { occurredAt: "asc" } },
      },
      orderBy: { createdAt: "desc" },
      take: input.limit,
    })
  }
}

export const backofficeClientInvoicesRepository = new BackofficeClientInvoicesRepository()
