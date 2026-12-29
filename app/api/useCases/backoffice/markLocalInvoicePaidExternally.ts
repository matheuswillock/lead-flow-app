import type {
  AttemptOwner,
  IBackofficeClientInvoicesRepository,
  RenewalPaymentRow,
} from "@/app/api/infra/data/repositories/backoffice/ClientInvoicesRepository/IBackofficeClientInvoicesRepository"
import type { IBillingGracePaymentRepository } from "@/app/api/infra/data/repositories/billingGracePayment/IBillingGracePaymentRepository"
import type { PurchaseConfirmedEventInput } from "@/app/api/services/backofficeEventNotifier/IBackofficeEventNotifierService"
import {
  parsePurchaseInvoiceId,
  purchaseAttemptOwner,
} from "@/app/api/services/backofficeInvoices/PurchaseInvoiceSource"
import {
  groupRenewalAttempts,
  parseRenewalInvoiceId,
  renewalAttemptOwner,
} from "@/app/api/services/backofficeInvoices/RenewalInvoiceSource"
import {
  parseAdhesionExternalInvoiceId,
  readInstallmentLedger,
} from "@/lib/backoffice-adhesions/installment-ledger"
import { EXTERNAL_PAYMENT_MAY_BE_RECORDED, type ExternalPaymentRecord } from "@/lib/billing/external-payment"
import type { LeadAuditContext } from "@/lib/leads/lead-audit-context"
import { Output } from "@/lib/output"
import { PAYMENT_PROVIDER_OWNER_TYPES } from "@/lib/payment-provider/owner-types"
import { buildPlatformPurchaseSale } from "./externalPaymentSaleNotification"
import type { BackofficeAuditActor, BackofficeExternalPaymentInput } from "./IBackofficePlatformUsersUseCase"
import {
  checkProviderAttemptAllowsExternalPayment,
  parseExternalPaymentInput,
  type ExternalPaymentUseCaseDeps,
} from "./markInvoicePaidExternally"

export type LocalInvoiceExternalPaymentDeps = {
  readonly invoices: Pick<
    IBackofficeClientInvoicesRepository,
    "listAdhesions" | "listRenewals" | "listPurchases" | "listProviderAttempts"
  >
  readonly renewals: Pick<IBillingGracePaymentRepository, "recordExternalPayment">
  readonly queryProviderStatus: ExternalPaymentUseCaseDeps["queryProviderStatus"]
  /** Liquida a renovação pelo mesmo caminho do webhook, que também avisa a venda. */
  readonly settleRenewal: (input: {
    ownerId: string
    externalId: string
    amountInCents: number
    paidAt: Date
    audit: LeadAuditContext
  }) => Promise<void>
  readonly settleInstallment: (input: {
    adhesionId: string
    ledgerIndex: number
    externalPayment: ExternalPaymentRecord
  }) => Promise<{ ok: true } | { ok: false; error: string }>
  /** Encerra os pagamentos em aberto da adesão: um que chegue depois vai para revisão manual. */
  readonly supersedePendingAdhesionPayments: (adhesionId: string) => Promise<void>
  readonly applyPurchase: (input: {
    purchaseId: string
    asaasPaymentId: null
    externalPayment: ExternalPaymentRecord
  }) => Promise<Output>
  readonly findBuyerEmail: (masterProfileId: string) => Promise<string | null>
  readonly notifySale: (input: PurchaseConfirmedEventInput) => Promise<void>
  readonly now?: () => Date
}

type Request = {
  readonly masterProfileId: string
  readonly invoiceId: string
  readonly input: BackofficeExternalPaymentInput
  readonly actor: BackofficeAuditActor
}

/** `handled: false` devolve o id que o fluxo de cobranças remotas deve tratar. */
type LocalSettlement =
  | { readonly handled: true; readonly output: Output }
  | { readonly handled: false; readonly invoiceId: string }

type Target = { readonly masterProfileId: string; readonly actor: BackofficeAuditActor }

const failure = (message: string) => new Output(false, [], [message], null)
const NOT_FOUND = failure("Fatura não encontrada")
const ALREADY_PAID = failure("Esta fatura já foi paga ou aplicada")
const SUCCESS_MESSAGE = "Fatura marcada como paga externamente com sucesso"

/**
 * Baixa externa das faturas cujas cobranças ficam no nosso banco: renovação, parcela de adesão e
 * compra avulsa. Cobrança ainda aberta ou já paga no provedor bloqueia a baixa, para o cliente não
 * pagar duas vezes.
 */
export async function executeMarkLocalInvoicePaidExternally(
  { masterProfileId, invoiceId, input, actor }: Request,
  deps: LocalInvoiceExternalPaymentDeps
): Promise<LocalSettlement> {
  const renewalId = parseRenewalInvoiceId(invoiceId)
  const purchaseId = parsePurchaseInvoiceId(invoiceId)
  const installment = parseAdhesionExternalInvoiceId(invoiceId)
  if (!renewalId && !purchaseId && !installment) return { handled: false, invoiceId }

  try {
    const parsed = parseExternalPaymentInput(input, actor, deps.now?.() ?? new Date())
    if (parsed instanceof Output) return { handled: true, output: parsed }
    const target = { masterProfileId, actor }
    const settlement = renewalId
      ? { handled: true as const, output: await settleRenewal(renewalId, target, parsed, deps) }
      : purchaseId
        ? await settlePurchase(purchaseId, target, parsed, deps)
        : await settleInstallment(installment!, target, parsed, deps)
    if (settlement.handled && settlement.output.isValid) {
      console.info("[markLocalInvoicePaidExternally]", {
        actorProfileId: actor.profileId,
        actorBackofficeUserId: actor.backofficeUserId,
        masterProfileId,
        invoiceId,
        reference: parsed.reference,
        hasProofUrl: Boolean(parsed.proofUrl),
      })
    }
    return settlement
  } catch (error) {
    console.error("[markLocalInvoicePaidExternally]", { masterProfileId, invoiceId, error })
    return {
      handled: true,
      output: new Output(
        false,
        [],
        ["Erro ao marcar a fatura como paga externamente"],
        EXTERNAL_PAYMENT_MAY_BE_RECORDED
      ),
    }
  }
}

const succeeded = (invoiceId: string, externalPayment: ExternalPaymentRecord) =>
  new Output(true, [SUCCESS_MESSAGE], [], { id: invoiceId, externalPayment })

/** Confere no provedor toda cobrança já emitida para a fatura, não só a última. */
async function findBlockingCharge(
  owners: readonly AttemptOwner[],
  deps: LocalInvoiceExternalPaymentDeps
): Promise<Output | null> {
  for (const attempt of await deps.invoices.listProviderAttempts(owners)) {
    const blocked = await checkProviderAttemptAllowsExternalPayment(attempt, deps.queryProviderStatus)
    if (blocked) return blocked
  }
  return null
}

const isRenewalPaid = (payment: RenewalPaymentRow) =>
  payment.status === "completed" || (payment.status === "confirmed" && payment.externalPayment === null)

async function settleRenewal(
  renewalId: string,
  { masterProfileId, actor }: Target,
  externalPayment: ExternalPaymentRecord,
  deps: LocalInvoiceExternalPaymentDeps
): Promise<Output> {
  const groups = groupRenewalAttempts(await deps.invoices.listRenewals(masterProfileId))
  const group = groups.find((attempts) => attempts.some((attempt) => attempt.id === renewalId))
  const current = group?.at(-1)
  if (!group || !current) return NOT_FOUND
  if (isRenewalPaid(current)) return ALREADY_PAID

  const blocked = await findBlockingCharge(group.map(renewalAttemptOwner), deps)
  if (blocked) return blocked
  if (!(await deps.renewals.recordExternalPayment(current.id, externalPayment))) return ALREADY_PAID

  await deps.settleRenewal({
    ownerId: current.id,
    externalId: externalPayment.reference,
    amountInCents: current.amountCents,
    paidAt: new Date(externalPayment.paidAt),
    audit: { actorProfileId: actor.profileId, source: "backoffice" },
  })
  return succeeded(`renewal:${current.id}`, externalPayment)
}

async function settleInstallment(
  { adhesionId, index }: { adhesionId: string; index: number },
  { masterProfileId }: Target,
  externalPayment: ExternalPaymentRecord,
  deps: LocalInvoiceExternalPaymentDeps
): Promise<LocalSettlement> {
  const adhesion = (await deps.invoices.listAdhesions(masterProfileId)).find((item) => item.id === adhesionId)
  const entry = adhesion && readInstallmentLedger(adhesion.installmentLedger).find((item) => item.index === index)
  if (!adhesion || !entry) return { handled: true, output: NOT_FOUND }
  if (entry.status === "paid") return { handled: true, output: ALREADY_PAID }
  // A parcela já tem cobrança emitida: quem sabe cancelá-la no provedor é o outro fluxo.
  if (entry.externalId) return { handled: false, invoiceId: entry.externalId }

  const blocked = await findBlockingCharge(
    adhesion.payments
      .filter((payment) => payment.status === "pending")
      .map((payment) => ({
        tenantId: adhesion.id,
        ownerType: PAYMENT_PROVIDER_OWNER_TYPES.BACKOFFICE_ADHESION,
        ownerId: payment.id,
      })),
    deps
  )
  if (blocked) return { handled: true, output: blocked }

  const settled = await deps.settleInstallment({ adhesionId, ledgerIndex: index, externalPayment })
  if (!settled.ok) return { handled: true, output: failure(settled.error) }
  await deps.supersedePendingAdhesionPayments(adhesionId)
  return { handled: true, output: succeeded(`adhesion-ledger:${adhesionId}:${index}`, externalPayment) }
}

async function settlePurchase(
  purchaseId: string,
  { masterProfileId }: Target,
  externalPayment: ExternalPaymentRecord,
  deps: LocalInvoiceExternalPaymentDeps
): Promise<LocalSettlement> {
  const purchase = (await deps.invoices.listPurchases(masterProfileId)).find((item) => item.id === purchaseId)
  if (!purchase) return { handled: true, output: NOT_FOUND }
  if (purchase.legacyChargeId) return { handled: false, invoiceId: purchase.legacyChargeId }

  const blocked = await findBlockingCharge([purchaseAttemptOwner(purchase)], deps)
  if (blocked) return { handled: true, output: blocked }

  const applied = await deps.applyPurchase({ purchaseId, asaasPaymentId: null, externalPayment })
  if (!applied.isValid) return { handled: true, output: applied }
  await deps.notifySale(
    buildPlatformPurchaseSale({
      buyerEmail: (await deps.findBuyerEmail(masterProfileId)) ?? "",
      paidAt: externalPayment.paidAt,
      asaasPaymentId: externalPayment.reference,
      purchaseId,
      details: applied.result,
    })
  )
  return { handled: true, output: succeeded(`external-payment:platform-purchase:${purchaseId}`, externalPayment) }
}
