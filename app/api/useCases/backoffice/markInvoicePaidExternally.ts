import type { AsaasAccountId } from "@/lib/asaas"
import type { PaymentProviderEnvironment } from "@/lib/payment-provider/types"
import { Output } from "@/lib/output"
import {
  buildPendingActionInvoiceId,
  parsePendingActionInvoiceId,
} from "@/app/api/shared/billing/invoiceClassification"
import { parseAdhesionExternalInvoiceId } from "@/lib/backoffice-adhesions/installment-ledger"
import type { BackofficeAdhesionInvoiceSource } from "@/app/api/infra/data/repositories/backoffice/backofficeAdhesion/IBackofficeAdhesionRepository"
import type {
  BackofficeAuditActor,
  BackofficeExternalPaymentInput,
} from "./IBackofficePlatformUsersUseCase"
import type { ExternalPaymentMetadata } from "@/app/api/useCases/pendingActions/PendingActionUseCase"
import type { PurchaseConfirmedEventInput } from "@/app/api/services/backofficeEventNotifier/IBackofficeEventNotifierService"
import type {
  RegisterInvoiceExternalPaymentInput,
  RegisterInvoiceExternalPaymentResult,
} from "@/app/api/infra/data/repositories/invoiceExternalPayment/IInvoiceExternalPaymentRepository"
import { listProofUrls } from "@/lib/billing/external-payment"
import { billingTypeOf } from "@/app/api/services/backofficeInvoices/localPayment"
import { buildPendingActionSale } from "./externalPaymentSaleNotification"
import {
  parseExternalPaymentInvoiceId,
  resolveExternalPaymentOrigin,
} from "@/app/api/shared/billing/externalPaymentInvoice"
import { markLinkedPaymentExternally } from "./markLinkedPaymentExternally"

const CHARGED_STATUSES = new Set(["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"])

export interface ExternalPaymentAsaasItem {
  id: string
  status?: string
  deleted?: boolean
  externalReference?: string
  value?: number | string | null
  dueDate?: string | null
  description?: string | null
  /** Id da assinatura recorrente do Asaas; presente nas renovações. */
  subscription?: string | null
}

export interface ExternalPaymentUseCaseDeps {
  findMasterById: (masterProfileId: string) => Promise<{
    id: string
    email: string
    asaasCustomerId: string | null
    asaasCustomerAccount: AsaasAccountId
  } | null>
  findAdhesionsByProfileId: (masterProfileId: string) => Promise<BackofficeAdhesionInvoiceSource[]>
  findPendingActionById: (id: string) => Promise<{
    id: string
    masterId: string
    actionType: string
    status: string
    paymentId: string | null
    asaasAccount: AsaasAccountId | null
    provider: string | null
    providerAttemptId: string | null
    payload: unknown
  } | null>
  findPendingActionByPaymentId: (paymentId: string) => Promise<{
    id: string
    masterId: string
    actionType: string
    status: string
    paymentId: string | null
    asaasAccount: AsaasAccountId | null
    provider: string | null
    providerAttemptId: string | null
    payload: unknown
  } | null>
  findProviderAttemptById: (attemptId: string) => Promise<{
    id: string
    ownerType: string
    ownerId: string
    provider: string
    environment: PaymentProviderEnvironment
    externalAccountContext: string
    externalId: string | null
    status: string
    /** Instruções gravadas com a cobrança; dizem se ela é de PIX ou cartão. */
    paymentInstructions: unknown
  } | null>
  queryProviderStatus: (input: {
    provider: string
    environment: PaymentProviderEnvironment
    externalAccountContext: string
    externalId: string
    method: "PIX" | "CARD"
  }) => Promise<{ status: string }>
  cancelAsaasPayment: (
    paymentId: string,
    account: AsaasAccountId
  ) => Promise<{ ok: true } | { ok: false; error: string }>
  clearPendingActionPaymentId: (pendingActionId: string) => Promise<void>
  findAsaasPaymentAcrossAccounts: (
    paymentId: string,
    accounts: Array<{ account: AsaasAccountId; customerId: string }>
  ) => Promise<{ account: AsaasAccountId; payment: ExternalPaymentAsaasItem } | null>
  resolveKnownAsaasAccounts: (
    profile: { asaasCustomerId: string | null; asaasCustomerAccount: AsaasAccountId },
    adhesions: BackofficeAdhesionInvoiceSource[]
  ) => Array<{ account: AsaasAccountId; customerId: string }>
  guardLegacyInvoiceWrite: (account: AsaasAccountId) => Output | null
  applyExternalPayment: (
    pendingActionId: string,
    externalPayment: ExternalPaymentMetadata
  ) => Promise<Output>
  findPlatformPurchase: (purchaseId: string) => Promise<{
    id: string
    status: string
    asaasPaymentId: string | null
  } | null>
  applyPlatformPurchaseExternalPayment: (input: {
    purchaseId: string
    asaasPaymentId: string
    account: AsaasAccountId
    externalPayment: ExternalPaymentMetadata
  }) => Promise<Output>
  findChangeOrder: (orderId: string) => Promise<{
    id: string
    masterProfileId: string
    status: string
    asaasPaymentId: string | null
    asaasAccount: AsaasAccountId
  } | null>
  applyChangeOrderExternalPayment: (input: {
    orderId: string
    masterProfileId: string
    asaasPaymentId: string
    account: AsaasAccountId
    externalPayment: ExternalPaymentMetadata
  }) => Promise<Output>
  /** Marca a parcela da adesão como paga externamente e chama `cancelCharge` (desfaz a marca se falhar). */
  applyAdhesionInstallmentExternalPayment: (input: {
    adhesionId: string
    asaasPaymentId: string
    externalPayment: ExternalPaymentMetadata
    cancelCharge: () => Promise<{ ok: true } | { ok: false; error: string }>
  }) => Promise<{ ok: true } | { ok: false; error: string }>
  /** Grava a baixa de cobrança sem registro local e, nas renovações, avança a assinatura. */
  registerAsaasChargeExternalPayment: (
    input: RegisterInvoiceExternalPaymentInput
  ) => Promise<RegisterInvoiceExternalPaymentResult>
  /** Notificação de venda confirmada (a mesma do webhook); nunca lança. */
  notifySale: (input: PurchaseConfirmedEventInput) => Promise<void>
  now?: () => Date
}

const NO_LOCAL_RECORD_MESSAGE =
  "Baixa externa indisponível para esta cobrança: ela não está ligada a uma ação pendente, parcela de adesão, compra ou ordem de alteração"

function logExternalPayment(entry: {
  actor: BackofficeAuditActor
  masterProfileId: string
  invoiceId: string
  origin: string
  externalPayment: ExternalPaymentMetadata
  pendingActionId?: string
  provider?: string
}): void {
  console.info("[BackofficePlatformUsersUseCase][markMasterUserInvoicePaidExternally]", {
    actorProfileId: entry.actor.profileId,
    actorBackofficeUserId: entry.actor.backofficeUserId,
    actorEmail: entry.actor.backofficeEmail,
    masterProfileId: entry.masterProfileId,
    invoiceId: entry.invoiceId,
    origin: entry.origin,
    pendingActionId: entry.pendingActionId,
    provider: entry.provider,
    reference: entry.externalPayment.reference,
    hasProofUrl: Boolean(entry.externalPayment.proofUrl),
    paidAt: entry.externalPayment.paidAt,
  })
}

function isValidExternalProofUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === "http:" || parsed.protocol === "https:"
  } catch {
    return false
  }
}

/** Valida referência e comprovante e monta o registro da baixa; devolve `Output` de falha se inválido. */
export function parseExternalPaymentInput(
  input: BackofficeExternalPaymentInput,
  actor: BackofficeAuditActor,
  now: Date
): ExternalPaymentMetadata | Output {
  const reference = typeof input.reference === "string" ? input.reference.trim() : ""
  if (!reference) {
    return new Output(false, [], ["Informe a referência do pagamento externo"], null)
  }

  const proofUrl =
    typeof input.proofUrl === "string" && input.proofUrl.trim() ? input.proofUrl.trim() : null
  const additionalProofUrls = input.additionalProofUrls ?? []
  const proofUrls = listProofUrls({ proofUrl, additionalProofUrls })
  if (!proofUrls.every(isValidExternalProofUrl)) {
    return new Output(
      false,
      [],
      ["Informe uma URL válida para o comprovante (http:// ou https://)"],
      null
    )
  }

  const paidAtDate = input.paidAt ? new Date(input.paidAt) : now
  const paidAt = Number.isNaN(paidAtDate.getTime()) ? now.toISOString() : paidAtDate.toISOString()
  return {
    reference,
    proofUrl,
    ...(additionalProofUrls.length > 0 ? { additionalProofUrls } : {}),
    operatorId: actor.profileId,
    paidAt,
  }
}

type TargetPendingAction = NonNullable<
  Awaited<ReturnType<ExternalPaymentUseCaseDeps["findPendingActionById"]>>
>

/** Recusa a baixa quando a ação não está pendente ou o provedor tem cobrança aberta/paga; cancela a cobrança Asaas aberta. */
async function prepareActionChargeForExternalPayment(
  targetAction: TargetPendingAction,
  remoteAsaas: { paymentId: string; account: AsaasAccountId } | null,
  deps: ExternalPaymentUseCaseDeps
): Promise<Output | null> {
  if (targetAction.status === "applied") {
    return new Output(false, [], ["Esta fatura já foi paga ou aplicada"], null)
  }

  if (targetAction.status !== "pending") {
    return new Output(
      false,
      [],
      ["Apenas faturas pendentes podem ser marcadas como pagas externamente"],
      null
    )
  }

  if (targetAction.provider) {
    // Multi-provider (ex.: AbacatePay): não chama Asaas; só permite baixa externa quando não há cobrança aberta ou já paga no provedor.
    return checkProviderChargeAllowsExternalPayment(targetAction, deps)
  }

  if (remoteAsaas || targetAction.paymentId) {
    const asaasPaymentId = remoteAsaas?.paymentId ?? targetAction.paymentId!
    const asaasAccount = remoteAsaas?.account ?? targetAction.asaasAccount ?? "primary"
    const legacyGate = deps.guardLegacyInvoiceWrite(asaasAccount)
    if (legacyGate) return legacyGate

    const cancelResult = await deps.cancelAsaasPayment(asaasPaymentId, asaasAccount)
    if (!cancelResult.ok) {
      return new Output(false, [], [cancelResult.error], null)
    }

    if (targetAction.paymentId) {
      await deps.clearPendingActionPaymentId(targetAction.id)
    }
  }

  return null
}

async function checkProviderChargeAllowsExternalPayment(
  targetAction: TargetPendingAction,
  deps: ExternalPaymentUseCaseDeps
): Promise<Output | null> {
  if (!targetAction.providerAttemptId) return null

  const attempt = await deps.findProviderAttemptById(targetAction.providerAttemptId)
  return checkProviderAttemptAllowsExternalPayment(attempt, deps.queryProviderStatus)
}

type ChargeAttempt = Pick<
  NonNullable<Awaited<ReturnType<ExternalPaymentUseCaseDeps["findProviderAttemptById"]>>>,
  "provider" | "environment" | "externalAccountContext" | "externalId" | "status" | "paymentInstructions"
>

/**
 * Regra do provedor sem cancelamento: cobrança paga ou ainda aberta bloqueia a baixa, porque o provedor
 * não cancela. Sem tentativa, sem id no provedor ou já recusada, não há cobrança a conferir.
 */
export async function checkProviderAttemptAllowsExternalPayment(
  attempt: ChargeAttempt | null,
  queryProviderStatus: ExternalPaymentUseCaseDeps["queryProviderStatus"]
): Promise<Output | null> {
  if (attempt?.status === "CONFIRMED") {
    return new Output(false, [], ["Esta fatura já está paga no provedor"], null)
  }
  if (!attempt?.externalId || attempt.status === "FAILED") return null

  let remote: { status: string }
  try {
    remote = await queryProviderStatus({
      provider: attempt.provider,
      environment: attempt.environment,
      externalAccountContext: attempt.externalAccountContext,
      externalId: attempt.externalId,
      method: billingTypeOf(attempt.paymentInstructions) === "CREDIT_CARD" ? "CARD" : "PIX",
    })
  } catch (queryError) {
    console.warn(
      "[BackofficePlatformUsersUseCase][markMasterUserInvoicePaidExternally] Falha ao consultar provedor antes da baixa externa:",
      queryError
    )
    return new Output(
      false,
      [],
      ["Não foi possível consultar a cobrança no provedor antes da baixa externa"],
      null
    )
  }

  if (remote.status === "CONFIRMED") {
    return new Output(false, [], ["Esta fatura já está paga no provedor"], null)
  }
  if (remote.status === "PENDING" || remote.status === "UNKNOWN") {
    return new Output(
      false,
      [],
      [
        "Há uma cobrança aberta no provedor que não pode ser cancelada automaticamente; aguarde o vencimento ou trate no provedor antes da baixa externa",
      ],
      null
    )
  }
  return null
}

async function notifyPendingActionSale(
  deps: ExternalPaymentUseCaseDeps,
  buyerEmail: string,
  action: TargetPendingAction,
  remoteAsaas: { paymentId: string } | null,
  externalPayment: ExternalPaymentMetadata
): Promise<void> {
  await deps.notifySale(
    buildPendingActionSale({
      buyerEmail,
      paidAt: externalPayment.paidAt,
      pendingActionId: action.id,
      asaasPaymentId: remoteAsaas?.paymentId ?? action.paymentId,
      payload: action.payload,
    })
  )
}

/** Só a baixa de cobrança sem registro local informa até quando a assinatura foi renovada. */
function readRenewedUntil(origin: string, result: unknown): { renewedUntil?: string | null } {
  if (origin !== "asaas_unlinked") return {}
  const value = (result as { renewedUntil?: unknown } | null)?.renewedUntil
  return { renewedUntil: typeof value === "string" ? value : null }
}

export async function executeMarkMasterUserInvoicePaidExternally(
  masterProfileId: string,
  invoiceId: string,
  input: BackofficeExternalPaymentInput,
  actor: BackofficeAuditActor,
  deps: ExternalPaymentUseCaseDeps
): Promise<Output> {
  if (!invoiceId || invoiceId.trim().length === 0) {
    return new Output(false, [], ["ID da fatura é obrigatório"], null)
  }

  const parsed = parseExternalPaymentInput(input, actor, deps.now?.() ?? new Date())
  if (parsed instanceof Output) return parsed
  const externalPayment = parsed

  if (parseAdhesionExternalInvoiceId(invoiceId) || parseExternalPaymentInvoiceId(invoiceId)) {
    return new Output(false, [], ["Esta fatura já está paga externamente"], null)
  }

  const master = await deps.findMasterById(masterProfileId)
  if (!master) {
    return new Output(false, [], ["Usuário master não encontrado"], null)
  }

  let targetAction: Awaited<ReturnType<ExternalPaymentUseCaseDeps["findPendingActionById"]>> = null
  let remoteAsaas: { paymentId: string; account: AsaasAccountId } | null = null

  const pendingActionId = parsePendingActionInvoiceId(invoiceId)
  if (pendingActionId) {
    const action = await deps.findPendingActionById(pendingActionId)
    if (!action || action.masterId !== masterProfileId) {
      return new Output(false, [], ["Fatura não encontrada"], null)
    }
    targetAction = action
  } else {
    const adhesions = await deps.findAdhesionsByProfileId(masterProfileId)
    const knownAccounts = deps.resolveKnownAsaasAccounts(master, adhesions)
    if (knownAccounts.length === 0) {
      return new Output(false, [], ["Fatura não encontrada"], null)
    }

    const found = await deps.findAsaasPaymentAcrossAccounts(invoiceId, knownAccounts)
    if (!found) {
      return new Output(false, [], ["Fatura não encontrada"], null)
    }

    const { payment, account } = found
    const resolved = resolveExternalPaymentOrigin({
      externalReference: payment.externalReference,
      paymentId: payment.id,
      adhesions,
    })
    // Compra e ordem de alteração mantêm o próprio registro: uma baixa interrompida depois do
    // cancelamento no Asaas pode ser repetida mesmo com a cobrança já removida.
    const retryableAfterCancel =
      resolved?.origin === "platform_purchase" || resolved?.origin === "change_order"
    if (payment.deleted && !retryableAfterCancel) {
      return new Output(false, [], ["Esta cobrança foi removida"], null)
    }

    if (CHARGED_STATUSES.has(String(payment.status ?? ""))) {
      return new Output(false, [], ["Esta fatura já está paga"], null)
    }

    const fromExternal = parsePendingActionInvoiceId(payment.externalReference ?? "")
    const linked = fromExternal
      ? await deps.findPendingActionById(fromExternal)
      : payment.id
        ? await deps.findPendingActionByPaymentId(payment.id)
        : null

    if (linked && linked.masterId === masterProfileId) {
      targetAction = linked
      remoteAsaas = { paymentId: payment.id, account }
    } else if (resolved && resolved.origin !== "pending_action") {
      const linkedOutput = await markLinkedPaymentExternally({
        resolved,
        paymentId: payment.id,
        payment,
        account,
        masterProfileId,
        masterEmail: master.email,
        externalPayment,
        deps,
      })
      if (!linkedOutput.isValid) return linkedOutput
      logExternalPayment({ actor, masterProfileId, invoiceId, origin: resolved.origin, externalPayment })
      return new Output(true, ["Fatura marcada como paga externamente com sucesso"], [], {
        id: invoiceId,
        origin: resolved.origin,
        externalPayment,
        ...readRenewedUntil(resolved.origin, linkedOutput.result),
      })
    } else {
      return new Output(false, [], [NO_LOCAL_RECORD_MESSAGE], null)
    }
  }

  if (!targetAction) {
    return new Output(false, [], ["Fatura não encontrada"], null)
  }

  const blocked = await prepareActionChargeForExternalPayment(targetAction, remoteAsaas, deps)
  if (blocked) return blocked

  const applyOutput = await deps.applyExternalPayment(targetAction.id, externalPayment)
  if (!applyOutput.isValid) {
    return applyOutput
  }

  await notifyPendingActionSale(deps, master.email, targetAction, remoteAsaas, externalPayment)

  logExternalPayment({
    actor,
    masterProfileId,
    invoiceId,
    origin: "pending_action",
    externalPayment,
    pendingActionId: targetAction.id,
    provider: targetAction.provider ?? (remoteAsaas || targetAction.paymentId ? "asaas" : "none"),
  })

  return new Output(true, ["Fatura marcada como paga externamente com sucesso"], [], {
    id: buildPendingActionInvoiceId(targetAction.id),
    pendingActionId: targetAction.id,
    externalPayment,
  })
}
