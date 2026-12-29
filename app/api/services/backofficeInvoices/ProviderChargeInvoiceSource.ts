import {
  classifyAsaasPaymentInvoice as classifyChargeInvoice,
  parsePendingActionInvoiceId,
} from "@/app/api/shared/billing/invoiceClassification"
import { resolveExternalPaymentOrigin } from "@/app/api/shared/billing/externalPaymentInvoice"
import { parseChangeOrderExternalReference } from "@/lib/billing/change-order-external-reference"
import { parsePlatformPurchaseExternalReference } from "@/lib/billing/platform-purchase-external-reference"
import type {
  ChargeHistoryCapability,
  ProviderCharge,
  ProviderChargeMethod,
  ProviderChargeStatus,
} from "@/lib/payment-provider/contracts"
import type { ChargeHistorySelection } from "@/lib/payment-provider/provider-resolver"
import {
  buildInvoice,
  chargeClaim,
  INVOICE_PRECEDENCE,
  pendingActionClaim,
  type ClientInvoiceBillingType,
  type ClientInvoiceStatus,
  type InvoiceRecord,
} from "./clientInvoice"
import type { InvoiceSource, InvoiceSourceContext, InvoiceSourceResult } from "./InvoiceSource"
import { uniqueTexts } from "./localPayment"

type LedgerOwner = { readonly id: string; readonly installmentLedger: unknown }

export type RemoteCustomer = ChargeHistorySelection & { readonly customerId: string }

export type ProviderChargeInvoiceSourceDependencies = {
  /** Cadastros do cliente em provedores consultados remotamente e as adesões donas de parcelas. */
  readonly findCustomer: (context: InvoiceSourceContext) => Promise<{
    readonly accounts: readonly RemoteCustomer[]
    readonly adhesions: readonly LedgerOwner[]
  }>
  readonly resolveHistory: (selection: ChargeHistorySelection) => ChargeHistoryCapability
}

const STATUS: Record<ProviderChargeStatus, ClientInvoiceStatus> = {
  OPEN: "UPCOMING",
  OVERDUE: "OVERDUE",
  PAID: "PAID",
  REFUNDED: "REFUNDED",
  REFUSED: "REFUSED",
  CANCELED: "CANCELED",
  IN_REVIEW: "IN_REVIEW",
  UNKNOWN: "UNKNOWN",
}

const BILLING_TYPE: Record<ProviderChargeMethod, ClientInvoiceBillingType> = {
  PIX: "PIX",
  CARD: "CREDIT_CARD",
  BOLETO: "BOLETO",
  UNDEFINED: "UNDEFINED",
}

/** Cobranças que só existem no provedor. Conta que não responde não derruba as demais. */
export class ProviderChargeInvoiceSource implements InvoiceSource {
  readonly key = "provider_charges"

  constructor(private readonly dependencies: ProviderChargeInvoiceSourceDependencies) {}

  async list(context: InvoiceSourceContext): Promise<InvoiceSourceResult> {
    const { accounts, adhesions } = await this.dependencies.findCustomer(context)
    const results = await Promise.allSettled(
      accounts.map(async (account) => {
        const charges = await this.dependencies.resolveHistory(account).listCustomerCharges(account.customerId)
        return charges.map((charge) => toRecord(charge, account.provider, adhesions))
      })
    )
    const failures = results.filter((result) => result.status === "rejected")
    for (const failure of failures) {
      console.error("[ProviderChargeInvoiceSource][list]", { masterId: context.master.id, error: failure.reason })
    }
    return {
      records: results.flatMap((result) => (result.status === "fulfilled" ? result.value : [])),
      partial: failures.length > 0,
    }
  }

  async find(context: InvoiceSourceContext, invoiceId: string): Promise<InvoiceRecord | null> {
    const { accounts, adhesions } = await this.dependencies.findCustomer(context)
    let failure: unknown = null
    for (const account of accounts) {
      try {
        const charge = await this.dependencies
          .resolveHistory(account)
          .getCustomerCharge({ externalId: invoiceId, customerId: account.customerId })
        if (charge) return toRecord(charge, account.provider, adhesions)
      } catch (error) {
        failure = error
      }
    }
    if (failure) throw failure
    return null
  }
}

function toRecord(
  charge: ProviderCharge,
  provider: string,
  adhesions: readonly LedgerOwner[]
): InvoiceRecord {
  const status = STATUS[charge.status]
  const isOpen = status === "UPCOMING" || status === "OVERDUE"
  const classification = classifyChargeInvoice({
    subscription: charge.recurrenceId,
    externalReference: charge.reference,
    description: charge.description,
  })
  const pendingActionId = parsePendingActionInvoiceId(charge.reference ?? "")
  const origin = resolveExternalPaymentOrigin({
    externalReference: charge.reference,
    paymentId: charge.externalId,
    adhesions: [...adhesions],
  })
  const value = charge.amountInCents / 100
  const reais = (cents: number | null, fallback: number) => (cents === null ? fallback : cents / 100)
  const occurredOn = charge.createdOn ?? charge.dueOn
  const sortDate = new Date(charge.dueOn ?? charge.createdOn ?? 0).getTime()

  return {
    invoice: buildInvoice({
      id: charge.externalId,
      invoiceIdDisplay: charge.displayNumber ? `#${charge.displayNumber}` : charge.externalId,
      invoiceName: classification.invoiceName,
      invoiceKind: classification.invoiceKind,
      source: "provider",
      provider,
      status,
      value,
      netValue: reais(charge.netAmountInCents, value),
      originalValue: reais(charge.originalAmountInCents, value),
      interestValue: reais(charge.interestInCents, 0),
      billingType: BILLING_TYPE[charge.method],
      description: charge.description ?? "Descrição não informada",
      dateCreated: charge.createdOn,
      dueDate: charge.dueOn,
      paymentDate: charge.paidOn,
      confirmedDate: charge.confirmedOn,
      invoiceNumber: charge.displayNumber,
      installmentNumber: charge.installmentNumber,
      externalReference: charge.reference,
      invoiceUrl: charge.paymentUrl,
      bankSlipUrl: charge.bankSlipUrl,
      transactionReceiptUrl: charge.receiptUrl,
      pendingActionId,
      actions: {
        canEdit: isOpen,
        canCancel: isOpen,
        canMarkPaidExternally: isOpen && origin !== null,
        canNotify: isOpen,
      },
    }),
    sortDate: Number.isNaN(sortDate) ? 0 : sortDate,
    aliases: [],
    // Cobrança cancelada não representa mais a ação pendente, que pode ter sido cobrada de novo.
    claims: [
      chargeClaim(charge.externalId),
      ...(pendingActionId && status !== "CANCELED" ? [pendingActionClaim(pendingActionId)] : []),
    ],
    precedence: INVOICE_PRECEDENCE.PROVIDER_CHARGE,
    attempts: occurredOn
      ? [
          {
            id: charge.externalId,
            ownerId: null,
            provider,
            method: BILLING_TYPE[charge.method],
            status,
            amount: value,
            failureReason: null,
            externalId: charge.externalId,
            occurredAt: occurredOn,
          },
        ]
      : [],
    attemptOwners: [],
    notificationSourceIds: uniqueTexts([
      charge.externalId,
      pendingActionId,
      parseChangeOrderExternalReference(charge.reference ?? ""),
      parsePlatformPurchaseExternalReference(charge.reference ?? ""),
    ]),
  }
}
