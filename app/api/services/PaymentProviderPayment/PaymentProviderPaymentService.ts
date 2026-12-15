import type { IPlatformPurchaseRepository } from "@/app/api/infra/data/repositories/platformPurchase/IPlatformPurchaseRepository"
import type { IProfileRepository } from "@/app/api/infra/data/repositories/profile/IProfileRepository"
import type { IPaymentProviderIdentityRepository } from "@/app/api/infra/data/repositories/paymentProviderIdentity/IPaymentProviderIdentityRepository"
import type {
  IPaymentProviderSessionRepository,
  StoredPaymentProviderAttemptRecord,
} from "@/app/api/infra/data/repositories/paymentProviderSession/IPaymentProviderSessionRepository"
import type { PaymentProviderRouter } from "@/lib/payment-provider/router"
import type { OneTimePaymentCapability } from "@/lib/payment-provider/contracts"
import type {
  PaymentAttemptStatus,
  PaymentProviderEnvironment,
  PaymentMethod,
} from "@/lib/payment-provider/types"
import type { PlatformPurchaseStatus } from "@prisma/client"
import { assertBillingTypeAllowed } from "@/lib/payment-methods/availability"
import type {
  IPaymentProviderPaymentService,
  StartPaymentInput,
  StartedPayment,
} from "./IPaymentProviderPaymentService"

const ROUTE_VERSION = "PAY-PROV-PHASE-3"
const SESSION_TTL_MS = 30 * 60 * 1000
const PAYMENT_LEASE_TTL_MS = 60 * 1000

type ProviderResolver = (input: {
  readonly provider: "ASAAS" | "ABACATE_PAY"
  readonly environment: PaymentProviderEnvironment
  readonly externalAccountContext: string
}) => OneTimePaymentCapability | Promise<OneTimePaymentCapability>

export type PaymentProviderPaymentServiceDependencies = {
  readonly purchases: Pick<IPlatformPurchaseRepository, "findById" | "markPaidOnceForProvider"> & Partial<Pick<IPlatformPurchaseRepository, "update">>
  readonly profiles: Pick<IProfileRepository, "findBySupabaseId">
  readonly router: Pick<PaymentProviderRouter, "select">
  readonly sessions: IPaymentProviderSessionRepository
  readonly identities: IPaymentProviderIdentityRepository
  readonly resolveProvider: ProviderResolver
  readonly environment?: PaymentProviderEnvironment
  readonly now?: () => Date
}

export class PaymentProviderPaymentService implements IPaymentProviderPaymentService {
  private readonly now: () => Date
  private readonly environment: PaymentProviderEnvironment

  constructor(private readonly dependencies: PaymentProviderPaymentServiceDependencies) {
    this.now = dependencies.now ?? (() => new Date())
    this.environment = dependencies.environment ?? "DEV"
  }

  async startPayment(input: StartPaymentInput): Promise<StartedPayment> {
    validateInput(input)
    const profile = await this.dependencies.profiles.findBySupabaseId(input.supabaseId)
    if (!profile) throw new Error("Usuário não encontrado")

    const purchase = await this.dependencies.purchases.findById(input.purchaseId)
    if (!purchase || purchase.profileId !== profile.id) throw new Error("Checkout não encontrado")
    if (purchase.status === "paid") throw new Error("Checkout já foi pago")

    const method = resolveMethod(purchase.billingType, input.method)
    if (method === "CARD") await assertBillingTypeAllowed("CREDIT_CARD")
    const billingType = method === "CARD" ? "CREDIT_CARD" : "PIX"
    if (purchase.billingType !== billingType && this.dependencies.purchases.update) {
      await this.dependencies.purchases.update(purchase.id, { billingType })
    }
    const amountInCents = toCents(purchase.amount)
    const selected = await this.dependencies.router.select({
      environment: this.environment,
      requiredCapabilities: ["ONE_TIME_PAYMENT", method],
    })
    const provider = await this.dependencies.resolveProvider({
      provider: selected.provider,
      environment: selected.environment,
      externalAccountContext: selected.externalAccountContext,
    })
    const now = this.now()
    const tenantId = purchase.teamId ?? purchase.profileId
    const session = await this.dependencies.sessions.createSession({
      tenantId,
      ownerType: "PLATFORM_PURCHASE",
      ownerId: purchase.id,
      idempotencyKey: input.idempotencyKey.trim(),
      provider: selected.provider,
      environment: selected.environment,
      externalAccountContext: selected.externalAccountContext,
      route: "NEW_ROUTER",
      routeVersion: ROUTE_VERSION,
      expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
    })
    const attempt = await this.dependencies.sessions.createAttempt({
      sessionId: session.id,
      tenantId,
      ownerType: "PLATFORM_PURCHASE",
      ownerId: purchase.id,
      now,
      attemptNumber: 1,
      idempotencyKey: input.idempotencyKey.trim(),
      requestFingerprint: createRequestFingerprint(input, amountInCents),
      provider: selected.provider,
      environment: selected.environment,
      externalAccountContext: selected.externalAccountContext,
    })

    // Idempotent replay: if a prior call already advanced the attempt past
    // CREATED, return its persisted state instead of re-querying the provider.
    if (attempt.status !== "CREATED") {
      // Idempotent replay: if a prior call already advanced the attempt past
      // CREATED, return its persisted state instead of re-querying the provider.
      // Self-heal: a prior successful call may have won the attempt transition
      // but crashed before activating the purchase. Attempt status CONFIRMED
      // with a pending purchase indicates that window — activate now.
      let purchaseStatus: PlatformPurchaseStatus = purchase.status
      if (attempt.status === "CONFIRMED" && (purchaseStatus as string) !== "paid") {
        const activated = await this.dependencies.purchases.markPaidOnceForProvider({
          id: purchase.id,
          provider: selected.provider,
          externalId: attempt.externalId!,
          paidAt: this.now(),
        })
        if (activated) {
          purchaseStatus = "paid"
          const { emitPurchaseConfirmedNotification } = await import(
            "@/app/api/useCases/backofficeEventNotifier/notifyPurchaseConfirmedSafe"
          )
          await emitPurchaseConfirmedNotification({
            saleOrigin: "platform_purchase",
            saleId: purchase.id,
            paymentId: attempt.externalId!,
            buyerName: input.customer.name,
            buyerEmail: input.customer.email,
            planName: purchase.description || purchase.productSlug || purchase.purchaseType,
            amountCents: amountInCents,
            paymentMethod: method === "CARD" ? "CREDIT_CARD" : "PIX",
            provider: selected.provider === "ABACATE_PAY" ? "ABACATE_PAY" : "EXTERNAL",
            confirmedAt: this.now(),
          })
        }
      }
      return toStartedPayment(attempt, method, amountInCents, purchaseStatus, {
        ...(attempt.paymentInstructions ? { pix: attempt.paymentInstructions } : {}),
      })
    }

    const leasedAttempt = await this.dependencies.sessions.acquireAttemptLease({
      attemptId: attempt.id,
      tenantId,
      ownerType: "PLATFORM_PURCHASE",
      ownerId: purchase.id,
      purpose: "PAYMENT",
      now,
      ttlMs: PAYMENT_LEASE_TTL_MS,
    })
    let outcome: Awaited<ReturnType<typeof createProviderPayment>>
    try {
      outcome = await createProviderPayment(provider, method, input, purchase, amountInCents, attempt)
    } catch (error) {
      // Provider initiation failed definitively (e.g. rejected card token): the
      // attempt stays CREATED, so the lease must be released now — otherwise
      // every retry within the TTL would fail with LEASE_HELD.
      await releaseLeaseBestEffort(
        this.dependencies.sessions,
        leasedAttempt.id,
        leasedAttempt.lease,
        this.now(),
      )
      throw error
    }

    if (outcome.status === "UNKNOWN") {
      const updated = await this.dependencies.sessions.updateAttemptWithLease({
        attemptId: leasedAttempt.id,
        tenantId,
        ownerType: "PLATFORM_PURCHASE",
        ownerId: purchase.id,
        lease: leasedAttempt.lease,
        now: this.now(),
        status: "UNKNOWN",
        expectedStatus: "CREATED",
        operation: "PAYMENT",
        ...(outcome.externalId ? { externalId: outcome.externalId } : {}),
        ...(outcome.reconciliationReference
          ? { reconciliationReference: outcome.reconciliationReference }
          : {}),
        unknownReason: outcome.reason,
      })
      return {
        ...toStartedPayment(updated, method, amountInCents, purchase.status),
        requiresReconciliation: true,
        reason: outcome.reason,
      }
    }

    if (outcome.externalId) {
      await this.dependencies.identities.bind({
        provider: selected.provider,
        environment: selected.environment,
        externalAccountContext: selected.externalAccountContext,
        externalId: outcome.externalId,
        identityType: "PAYMENT",
        ownerType: "PLATFORM_PURCHASE",
        ownerId: purchase.id,
        tenantId,
        route: "NEW_ROUTER",
        routeVersion: ROUTE_VERSION,
      })
    }

    // The fenced attempt transition (CREATED → CONFIRMED/FAILED/DISPUTED) is the
    // authority for whether the purchase activates. Do it first so a concurrent
    // refund webhook cannot mark the purchase paid while the attempt becomes
    // REFUNDED.
    const updated = await this.dependencies.sessions.updateAttemptWithLease({
      attemptId: leasedAttempt.id,
      tenantId,
      ownerType: "PLATFORM_PURCHASE",
      ownerId: purchase.id,
      lease: leasedAttempt.lease,
      now: this.now(),
      status: outcome.status,
      expectedStatus: "CREATED",
      operation: "PAYMENT",
      ...(outcome.externalId ? { externalId: outcome.externalId } : {}),
      ...(outcome.pix ? { paymentInstructions: outcome.pix } : {}),
    })

    let purchaseStatus: PlatformPurchaseStatus = purchase.status
    if (outcome.status === "CONFIRMED" && outcome.externalId) {
      await this.dependencies.purchases.markPaidOnceForProvider({
        id: purchase.id,
        provider: selected.provider,
        externalId: outcome.externalId,
        paidAt: this.now(),
      })
      purchaseStatus = "paid"
      const { emitPurchaseConfirmedNotification } = await import(
        "@/app/api/useCases/backofficeEventNotifier/notifyPurchaseConfirmedSafe"
      )
      await emitPurchaseConfirmedNotification({
        saleOrigin: "platform_purchase",
        saleId: purchase.id,
        paymentId: outcome.externalId,
        buyerName: input.customer.name,
        buyerEmail: input.customer.email,
        planName: purchase.description || purchase.productSlug || purchase.purchaseType,
        amountCents: amountInCents,
        paymentMethod: method === "CARD" ? "CREDIT_CARD" : "PIX",
        provider: selected.provider === "ABACATE_PAY" ? "ABACATE_PAY" : "EXTERNAL",
        confirmedAt: this.now(),
      })
    }

    return toStartedPayment(updated, method, amountInCents, purchaseStatus, outcome)
  }
}

function validateInput(input: StartPaymentInput): void {
  if (!input.purchaseId.trim()) throw new Error("purchaseId é obrigatório")
  if (!input.supabaseId.trim()) throw new Error("supabaseId é obrigatório")
  if (!/^[^\s]{1,128}$/.test(input.idempotencyKey.trim())) {
    throw new Error("idempotencyKey inválida")
  }
  if (input.method !== "PIX" && input.method !== "CARD") throw new Error("Método inválido")
  if (!input.customer.name.trim() || !input.customer.email.trim()) {
    throw new Error("Dados do cliente incompletos")
  }
  if (input.method === "CARD") {
    if (!input.cardToken?.startsWith("ctok_")) throw new Error("Token de cartão obrigatório")
    if (!input.tokenIssuedAt || Number.isNaN(Date.parse(input.tokenIssuedAt))) {
      throw new Error("Data do token de cartão inválida")
    }
  }
}

function resolveMethod(billingType: string | null, requestedMethod: PaymentMethod): PaymentMethod {
  if (requestedMethod !== "PIX" && requestedMethod !== "CARD") throw new Error("Método incompatível com o checkout")
  if (billingType !== "PIX" && billingType !== "CREDIT_CARD" && billingType !== null) throw new Error("Método incompatível com o checkout")
  return requestedMethod
}

function toCents(amount: unknown): number {
  const value = typeof amount === "object" && amount !== null ? amount.toString() : String(amount)
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) throw new Error("Valor do checkout inválido")
  const cents = Math.round(Number(value) * 100)
  if (!Number.isSafeInteger(cents) || cents < 100) throw new Error("Valor do checkout inválido")
  return cents
}

function createRequestFingerprint(input: StartPaymentInput, amountInCents: number): string {
  return JSON.stringify({
    purchaseId: input.purchaseId,
    method: input.method,
    amountInCents,
    customer: input.customer,
    installments: input.installments ?? null,
    hasCardToken: Boolean(input.cardToken),
  })
}

async function createProviderPayment(
  provider: OneTimePaymentCapability,
  method: PaymentMethod,
  input: StartPaymentInput,
  purchase: { externalReference: string; productSlug: string; id: string },
  amountInCents: number,
  attempt: { id: string },
) {
  // Attempt-unique reference so an indeterminate initiation can be
  // correlated with the provider charge via metadata (webhooks) and the
  // provider query API (reconciliation). Format keeps the purchase prefix
  // for operational visibility while being globally unique.
  const attemptExternalReference = `${purchase.externalReference}:${attempt.id}`
  const common = {
    amountInCents,
    customer: input.customer,
    externalReference: attemptExternalReference,
    metadata: {
      purchaseId: input.purchaseId,
      productSlug: purchase.productSlug,
      attemptId: attempt.id,
    },
  }
  if (method === "PIX") return provider.createPixPayment(common)
  return provider.createCardPayment({
    ...common,
    token: input.cardToken!,
    tokenIssuedAt: new Date(input.tokenIssuedAt!),
    installments: input.installments,
  })
}

async function releaseLeaseBestEffort(
  sessions: Pick<IPaymentProviderSessionRepository, "releaseAttemptLease">,
  attemptId: string,
  lease: StoredPaymentProviderAttemptRecord["lease"],
  now: Date,
): Promise<void> {
  try {
    await sessions.releaseAttemptLease({ attemptId, lease, now })
  } catch (error) {
    console.error("[PaymentProviderPaymentService][release] Error", {
      attemptId,
      message: error instanceof Error ? error.message : "unknown",
    })
  }
}

function toStartedPayment(
  attempt: {
    id: string
    sessionId: string
    provider: "ASAAS" | "ABACATE_PAY"
    environment: "DEV" | "PRODUCTION"
    status: PaymentAttemptStatus
    externalId: string | null
  },
  method: PaymentMethod,
  amountInCents: number,
  purchaseStatus: PlatformPurchaseStatus,
  outcome?: {
    pix?: StartedPayment["pix"]
  },
): StartedPayment {
  return {
    sessionId: attempt.sessionId,
    attemptId: attempt.id,
    provider: attempt.provider,
    environment: attempt.environment,
    status: attempt.status,
    externalId: attempt.externalId,
    amountInCents,
    currency: "BRL",
    method,
    purchaseStatus,
    ...(outcome?.pix ? { pix: outcome.pix } : {}),
  }
}
