import { readExternalPaymentRecord } from "@/lib/billing/external-payment"
import { PAYMENT_PROVIDER_OWNER_TYPES } from "@/lib/payment-provider/owner-types"
import type {
  AttemptOwner,
  IBackofficeClientInvoicesRepository,
  RenewalPaymentRow,
} from "@/app/api/infra/data/repositories/backoffice/ClientInvoicesRepository/IBackofficeClientInvoicesRepository"
import {
  buildInvoice,
  chargeClaim,
  INVOICE_PRECEDENCE,
  NO_ACTIONS,
  type InvoiceRecord,
  type KnownAttempt,
} from "./clientInvoice"
import type { InvoiceSource, InvoiceSourceContext, InvoiceSourceResult } from "./InvoiceSource"
import {
  billingTypeOf,
  dateKey,
  expirationOf,
  localPaymentStatus,
  toKnownAttempt,
  uniqueTexts,
} from "./localPayment"

const RENEWAL_INVOICE_PREFIX = "renewal:"

export const buildRenewalInvoiceId = (paymentId: string) => `${RENEWAL_INVOICE_PREFIX}${paymentId}`

export function parseRenewalInvoiceId(invoiceId: string): string | null {
  return invoiceId.startsWith(RENEWAL_INVOICE_PREFIX)
    ? invoiceId.slice(RENEWAL_INVOICE_PREFIX.length) || null
    : null
}

const isPaid = (payment: RenewalPaymentRow) => payment.status === "completed" || payment.status === "confirmed"

/**
 * Cada nova geração de PIX ou cartão da mesma renovação cria uma linha. As linhas sem pagamento até a
 * próxima paga são tentativas dela; as que sobram no fim são a renovação ainda em aberto.
 */
export function groupRenewalAttempts(payments: readonly RenewalPaymentRow[]): RenewalPaymentRow[][] {
  const groups: RenewalPaymentRow[][] = []
  let open: RenewalPaymentRow[] = []
  for (const payment of [...payments].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
    open.push(payment)
    if (isPaid(payment)) {
      groups.push(open)
      open = []
    }
  }
  return open.length > 0 ? [...groups, open] : groups
}

/** Dono das sessões da renovação: a sessão nasce no time cobrado ou, sem time, na conta. */
export const renewalAttemptOwner = (payment: RenewalPaymentRow): AttemptOwner => ({
  tenantId: payment.teamId ?? payment.accountId,
  ownerType: PAYMENT_PROVIDER_OWNER_TYPES.BILLING_GRACE_PAYMENT,
  ownerId: payment.id,
})

export class RenewalInvoiceSource implements InvoiceSource {
  readonly key = "renewals"

  constructor(private readonly repository: Pick<IBackofficeClientInvoicesRepository, "listRenewals">) {}

  async list(context: InvoiceSourceContext): Promise<InvoiceSourceResult> {
    const payments = await this.repository.listRenewals(context.master.id)
    return { records: groupRenewalAttempts(payments).map((group) => renewalRecord(group, context)) }
  }
}

/** Na baixa externa o registro local fica pago, mas a tentativa no provedor não foi: ela falhou ou caducou. */
function renewalAttempt(payment: RenewalPaymentRow, now: Date): KnownAttempt {
  const attempt = toKnownAttempt(payment, now)
  if (!isPaid(payment) || !readExternalPaymentRecord(payment.externalPayment)) return attempt
  return { ...attempt, status: payment.failureReason ? "REFUSED" : "CANCELED" }
}

function renewalRecord(
  attempts: readonly RenewalPaymentRow[],
  { timezone, now }: InvoiceSourceContext
): InvoiceRecord {
  // O grupo termina na paga ou na tentativa mais recente: é ela que dá valor e situação à fatura.
  const current = attempts[attempts.length - 1]
  const externalPayment = isPaid(current) ? readExternalPaymentRecord(current.externalPayment) : null
  const status = externalPayment ? "PAID_EXTERNALLY" : localPaymentStatus(current, now)
  const createdOn = dateKey(current.createdAt, timezone)
  const expiresAt = expirationOf(current.paymentInstructions)
  const paidAt = isPaid(current) ? (current.confirmedAt?.toISOString() ?? null) : null
  const id = buildRenewalInvoiceId(current.id)

  return {
    invoice: buildInvoice({
      id,
      invoiceIdDisplay: "Renovação",
      invoiceName: "Assinatura",
      invoiceKind: "subscription",
      source: "renewal",
      provider: externalPayment ? null : current.provider,
      status,
      value: current.amountCents / 100,
      billingType: externalPayment ? "EXTERNAL" : billingTypeOf(current.paymentInstructions),
      description: "Renovação da assinatura",
      dateCreated: createdOn,
      dueDate: status === "UPCOMING" && expiresAt ? dateKey(expiresAt, timezone) : createdOn,
      paymentDate: paidAt,
      confirmedDate: paidAt,
      externalReference: externalPayment?.reference ?? current.providerExternalId,
      transactionReceiptUrl: externalPayment?.proofUrl ?? null,
      externalPayment,
      actions: { ...NO_ACTIONS, canMarkPaidExternally: !isPaid(current) },
    }),
    sortDate: new Date(paidAt ?? current.createdAt).getTime(),
    aliases: attempts.slice(0, -1).map((attempt) => buildRenewalInvoiceId(attempt.id)),
    claims: uniqueTexts(attempts.map((attempt) => attempt.providerExternalId)).map(chargeClaim),
    precedence: externalPayment ? INVOICE_PRECEDENCE.SETTLED_EXTERNALLY : INVOICE_PRECEDENCE.LOCAL_RECORD,
    attempts: attempts.map((attempt) => renewalAttempt(attempt, now)),
    attemptOwners: attempts.map(renewalAttemptOwner),
    notificationSourceIds: attempts.map((attempt) => attempt.id),
  }
}
