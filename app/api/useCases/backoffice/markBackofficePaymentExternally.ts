import type { AsaasAccountId } from "@/lib/asaas"
import type { ExternalPaymentRecord } from "@/lib/billing/external-payment"
import type { LeadAuditContext } from "@/lib/leads/lead-audit-context"
import { Output } from "@/lib/output"
import { PAYMENT_PROVIDER_OWNER_TYPES } from "@/lib/payment-provider/owner-types"
import type { PurchaseConfirmedEventInput } from "@/app/api/services/backofficeEventNotifier/IBackofficeEventNotifierService"
import type {
  BackofficePaymentProviderAttempt,
  IBackofficePaymentRepository,
} from "@/app/api/infra/data/repositories/backoffice/PaymentRepository/IBackofficePaymentRepository"
import type { IBackofficeClientRepository } from "@/app/api/infra/data/repositories/backoffice/ClientRepository/IBackofficeClientRepository"
import type { BackofficeAuditActor, BackofficeExternalPaymentInput } from "./IBackofficePlatformUsersUseCase"
import { buildChargeSale } from "./externalPaymentSaleNotification"
import {
  checkProviderAttemptAllowsExternalPayment,
  parseExternalPaymentInput,
  type ExternalPaymentUseCaseDeps,
} from "./markInvoicePaidExternally"

const SETTLED_STATUSES = new Set(["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"])
const OPEN_STATUSES = new Set(["PENDING", "OVERDUE"])

export type BackofficePaymentExternalPaymentDeps = {
  paymentRepo: Pick<
    IBackofficePaymentRepository,
    "findById" | "recordExternalPayment" | "findLatestProviderAttempt"
  >
  queryProviderStatus: ExternalPaymentUseCaseDeps["queryProviderStatus"]
  cancelAsaasPayment: (
    paymentId: string,
    account: AsaasAccountId
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  guardLegacyInvoiceWrite: (account: AsaasAccountId) => Promise<Output | null>
  /** Liquida pelo mesmo caminho do webhook (`PaymentOwnerSettlementService`, owner BACKOFFICE_PAYMENT). */
  settle: (input: {
    ownerId: string
    externalId: string
    amountInCents: number
    paidAt: Date
    audit: LeadAuditContext
  }) => Promise<void>
  notifySale: (input: PurchaseConfirmedEventInput) => Promise<void>
  /** E-mail do cliente da cobrança, para a notificação de venda identificar o comprador. */
  findBuyerEmail: (clientId: string) => Promise<string | null>
  now?: () => Date
}

const failure = (message: string) => new Output(false, [], [message], null)

/**
 * Baixa externa da cobrança avulsa do backoffice (`BackofficePayment`). Só pendente ou vencida;
 * paga/cancelada é recusada. Cobrança Asaas aberta é cancelada antes; cobrança de provedor
 * (AbacatePay) aberta ou paga bloqueia a baixa, porque o provedor não cancela.
 */
export async function executeMarkBackofficePaymentPaidExternally(
  paymentId: string,
  input: BackofficeExternalPaymentInput,
  actor: BackofficeAuditActor,
  deps: BackofficePaymentExternalPaymentDeps
): Promise<Output> {
  if (!paymentId?.trim()) return failure("ID da cobrança é obrigatório")

  const now = deps.now?.() ?? new Date()
  const parsed = parseExternalPaymentInput(input, actor, now)
  if (parsed instanceof Output) return parsed
  const externalPayment: ExternalPaymentRecord = parsed

  const payment = await deps.paymentRepo.findById(paymentId)
  if (!payment) return failure("Cobrança não encontrada")
  if (SETTLED_STATUSES.has(payment.status)) return failure("Esta cobrança já foi paga ou aplicada")
  if (!OPEN_STATUSES.has(payment.status)) {
    return failure("Apenas cobranças pendentes ou vencidas podem ser marcadas como pagas externamente")
  }

  const blocked = await prepareChargeForExternalPayment(payment, deps)
  if (blocked) return blocked

  const recorded = await deps.paymentRepo.recordExternalPayment(payment.id, externalPayment)
  if (!recorded) return failure("Esta cobrança já foi paga ou aplicada")

  const amountInCents = Math.round(Number(payment.amount) * 100)
  await deps.settle({
    ownerId: payment.id,
    externalId: externalPayment.reference,
    amountInCents,
    paidAt: new Date(externalPayment.paidAt),
    audit: { actorProfileId: actor.profileId, source: "backoffice" },
  })
  const buyerEmail = (await deps.findBuyerEmail(payment.clientId).catch(() => null)) ?? ""
  await deps.notifySale(
    buildChargeSale({
      buyerEmail,
      paidAt: externalPayment.paidAt,
      saleId: payment.id,
      paymentId: payment.asaasPaymentId ?? payment.id,
      amount: Number(payment.amount),
      description: payment.description,
      isRenewal: false,
    })
  )

  console.info("[BackofficePaymentUseCase][markPaymentPaidExternally]", {
    actorProfileId: actor.profileId,
    actorBackofficeUserId: actor.backofficeUserId,
    actorEmail: actor.backofficeEmail,
    paymentId: payment.id,
    provider: payment.provider ?? (payment.asaasPaymentId ? "asaas" : "none"),
    reference: externalPayment.reference,
    hasProofUrl: Boolean(externalPayment.proofUrl),
    paidAt: externalPayment.paidAt,
  })

  return new Output(true, ["Cobrança marcada como paga externamente com sucesso"], [], {
    id: payment.id,
    status: "RECEIVED",
    externalPayment,
  })
}

async function prepareChargeForExternalPayment(
  payment: NonNullable<Awaited<ReturnType<BackofficePaymentExternalPaymentDeps["paymentRepo"]["findById"]>>>,
  deps: BackofficePaymentExternalPaymentDeps
): Promise<Output | null> {
  if (payment.provider) {
    const attempt: BackofficePaymentProviderAttempt | null =
      await deps.paymentRepo.findLatestProviderAttempt(payment.id)
    return checkProviderAttemptAllowsExternalPayment(attempt, deps.queryProviderStatus)
  }

  if (payment.asaasPaymentId) {
    const legacyGate = await deps.guardLegacyInvoiceWrite(payment.asaasAccount)
    if (legacyGate) return legacyGate
    const cancelled = await deps.cancelAsaasPayment(payment.asaasPaymentId, payment.asaasAccount)
    if (!cancelled.ok) return failure(cancelled.error)
  }
  return null
}

/** Dependências de produção; imports dinâmicos mantêm fora do bundle da rota o que só a baixa usa. */
export function createDefaultBackofficePaymentExternalPaymentDeps(
  paymentRepo: BackofficePaymentExternalPaymentDeps["paymentRepo"],
  clientRepo: Pick<IBackofficeClientRepository, "findById">
): BackofficePaymentExternalPaymentDeps {
  return {
    paymentRepo,
    findBuyerEmail: async (clientId) => (await clientRepo.findById(clientId))?.email ?? null,
    queryProviderStatus: async (query) => {
      const { resolvePaymentQueryProvider } = await import(
        "@/app/api/useCases/paymentProviderPayment/paymentProviderPaymentComposition"
      )
      const provider = await resolvePaymentQueryProvider({
        provider: query.provider,
        environment: query.environment,
        externalAccountContext: query.externalAccountContext,
      })
      return provider.getStatus({ externalId: query.externalId, method: query.method })
    },
    cancelAsaasPayment: async (asaasPaymentId, account) => {
      const { cancelOpenAsaasPayment } = await import("./BackofficePlatformUsersUseCase")
      return cancelOpenAsaasPayment(asaasPaymentId, account)
    },
    guardLegacyInvoiceWrite: async (account) => {
      // Mesmo gate da baixa de fatura: conta legada só escreve com a exceção C31 ligada.
      const { guardLegacyInvoiceWrite, isLegacyInvoiceWritesEnabled } = await import(
        "./BackofficePlatformUsersUseCase"
      )
      return guardLegacyInvoiceWrite(account, isLegacyInvoiceWritesEnabled())
    },
    settle: async (settlement) => {
      const { createPaymentOwnerSettlement } = await import(
        "@/app/api/services/PaymentProviderPayment/paymentOwnerSettlementComposition"
      )
      await createPaymentOwnerSettlement().settleConfirmed({
        ownerType: PAYMENT_PROVIDER_OWNER_TYPES.BACKOFFICE_PAYMENT,
        ...settlement,
      })
    },
    notifySale: async (sale) => {
      const { emitPurchaseConfirmedNotification } = await import(
        "@/app/api/useCases/backofficeEventNotifier/notifyPurchaseConfirmedSafe"
      )
      await emitPurchaseConfirmedNotification(sale)
    },
  }
}
