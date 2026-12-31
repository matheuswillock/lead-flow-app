import { Prisma, type InvoiceExternalPayment } from "@prisma/client"
import { prisma } from "@/app/api/infra/data/prisma"
import type { AsaasAccountId } from "@/lib/asaas"
import { resolveExternalRenewal } from "@/app/api/shared/billing/externalRenewalPeriod"
import type {
  IInvoiceExternalPaymentRepository,
  RegisterInvoiceExternalPaymentInput,
  RegisterInvoiceExternalPaymentResult,
} from "./IInvoiceExternalPaymentRepository"

const UNIQUE_VIOLATION = "P2002"
// O cancelamento no Asaas roda dentro da transação; o padrão de 5 s é curto para uma chamada externa.
const TRANSACTION_TIMEOUT_MS = 20_000

class CancelChargeFailed extends Error {}

export class InvoiceExternalPaymentRepository implements IInvoiceExternalPaymentRepository {
  async findByPaymentId(
    asaasPaymentId: string,
    account: AsaasAccountId
  ): Promise<InvoiceExternalPayment | null> {
    return prisma.invoiceExternalPayment.findUnique({
      where: { asaasPaymentId_asaasAccount: { asaasPaymentId, asaasAccount: account } },
    })
  }

  async listByProfileId(profileId: string): Promise<InvoiceExternalPayment[]> {
    return prisma.invoiceExternalPayment.findMany({
      where: { profileId },
      orderBy: { createdAt: "desc" },
    })
  }

  async register(
    input: RegisterInvoiceExternalPaymentInput
  ): Promise<RegisterInvoiceExternalPaymentResult> {
    try {
      return await prisma.$transaction((tx) => this.registerInTransaction(tx, input), {
        timeout: TRANSACTION_TIMEOUT_MS,
      })
    } catch (error) {
      if (error instanceof CancelChargeFailed) {
        return { created: false, renewedUntil: null, cancelError: error.message }
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION) {
        return { created: false, renewedUntil: null }
      }
      throw error
    }
  }

  private async registerInTransaction(
    tx: Prisma.TransactionClient,
    input: RegisterInvoiceExternalPaymentInput
  ): Promise<RegisterInvoiceExternalPaymentResult> {
    await tx.invoiceExternalPayment.create({
      data: {
        profileId: input.profileId,
        asaasPaymentId: input.asaasPaymentId,
        asaasAccount: input.asaasAccount,
        asaasSubscriptionId: input.asaasSubscriptionId,
        amount: input.amount,
        dueDate: input.dueDate,
        description: input.description,
        reference: input.reference,
        proofUrl: input.proofUrl,
        additionalProofUrls: input.additionalProofUrls,
        operatorId: input.operatorId,
        paidAt: input.paidAt,
      },
    })
    const renewedUntil = input.renewSubscription ? await renewSubscription(tx, input) : null
    // Última etapa antes do commit: se o Asaas recusar o cancelamento, a baixa inteira é desfeita.
    const cancelled = await input.cancelCharge()
    if (!cancelled.ok) throw new CancelChargeFailed(cancelled.error)
    return { created: true, renewedUntil }
  }
}

/** Mesma escrita da regularização paga (`completeAndRestoreAccess`): Profile e ProfileSubscription. */
async function renewSubscription(
  tx: Prisma.TransactionClient,
  input: RegisterInvoiceExternalPaymentInput
): Promise<Date | null> {
  const [profile, subscription] = await Promise.all([
    tx.profile.findUnique({
      where: { id: input.profileId },
      select: { subscriptionNextDueDate: true, subscriptionStatus: true },
    }),
    tx.profileSubscription.findUnique({
      where: { profileId: input.profileId },
      select: { subscriptionNextDueDate: true, subscriptionStatus: true, subscriptionCycle: true },
    }),
  ])
  const renewal = resolveExternalRenewal({
    subscriptionStatus: subscription?.subscriptionStatus ?? profile?.subscriptionStatus ?? null,
    subscriptionCycle: subscription?.subscriptionCycle ?? null,
    currentDueDate: subscription?.subscriptionNextDueDate ?? profile?.subscriptionNextDueDate ?? null,
    chargeDueDate: input.dueDate,
    now: input.now,
  })
  if (!renewal) return null

  const data = { subscriptionStatus: "active" as const, subscriptionNextDueDate: renewal.nextDueDate }
  await tx.profile.update({ where: { id: input.profileId }, data })
  await tx.profileSubscription.updateMany({ where: { profileId: input.profileId }, data })
  return renewal.nextDueDate
}

export const invoiceExternalPaymentRepository = new InvoiceExternalPaymentRepository()
