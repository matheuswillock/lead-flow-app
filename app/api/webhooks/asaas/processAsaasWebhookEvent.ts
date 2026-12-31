import { PaymentRepository } from "@/app/api/infra/data/repositories/payment/PaymentRepository";
import type { PaymentValidationResult } from "@/app/api/services/PaymentValidation/IPaymentValidationService";
import type {
  AsaasPayment,
  AsaasSubscription,
} from "@/app/api/services/PaymentValidation/AsaasWebhookTypes";
import { PaymentValidationService } from "@/app/api/services/PaymentValidation/PaymentValidationService";
import { PaymentValidationUseCase } from "@/app/api/useCases/payments/PaymentValidationUseCase";
import { getFullUrl } from "@/lib/utils/app-url";
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted";
import { invalidateAccountAccessStatusCache } from "@/lib/cache/invalidation";
import type { AsaasAccountId } from "@/lib/asaas";

export type AsaasWebhookBody = {
  id?: string;
  event?: string;
  payment?: {
    id?: string;
    status?: string;
    billingType?: string;
    value?: number;
    externalReference?: string;
    checkoutSession?: string;
    subscription?: string;
    invoiceUrl?: string;
  };
  subscription?: {
    id?: string;
    customer?: string;
    externalReference?: string;
    value?: number;
    nextDueDate?: string;
    cycle?: string;
    status?: string;
  };
};

// Achado cursor[bot] no PR #1137 (P1): o gate anterior só escalava a
// string genérica exata ("Erro ao processar pagamento do operador"), então
// falhas posteriores ao incremento da assinatura (auth do Supabase, criação
// de usuário) caíam num Output(false) com OUTRA mensagem e nunca eram
// retentadas — cliente cobrado, operador nunca entregue, sem sinal. A lista
// abaixo é o allowlist do que é *legitimamente* não-retryável (ocorre antes
// de qualquer efeito colateral de cobrança): tudo que não bater aqui escala
// para o outbox/retry por padrão (fail-safe, não fail-silent).
const NON_RETRYABLE_OPERATOR_CHECKOUT_OUTCOMES = [
  "Operador pendente não encontrado",
  "Operador já foi criado",
  "Pagamento não vinculado a assinatura",
  "Manager não possui assinatura anterior",
];

export function resolveAsaasWebhookEventId(body: AsaasWebhookBody): string {
  const explicitId = typeof body.id === "string" ? body.id.trim() : "";
  if (explicitId) return explicitId;

  const paymentId = body.payment?.id;
  const subscriptionId = body.subscription?.id;
  const event = body.event ?? "unknown";

  if (paymentId) return `${event}:payment:${paymentId}`;
  if (subscriptionId) return `${event}:subscription:${subscriptionId}`;
  return `${event}:${Date.now()}`;
}

function parseBrazilianDate(dateStr: string): Date | null {
  if (!dateStr) return null;

  const parts = dateStr.split("/");
  if (parts.length !== 3) return null;

  const [day, month, year] = parts;
  const isoDate = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  const date = new Date(isoDate);

  return Number.isNaN(date.getTime()) ? null : date;
}

export async function processAsaasWebhookEvent(
  body: AsaasWebhookBody,
  account: AsaasAccountId
): Promise<void> {
  const startedAt = Date.now();
  const eventId = resolveAsaasWebhookEventId(body);

  console.info("[AsaasWebhookRoute][process] start", {
    eventId,
    account,
    event: body.event,
    paymentId: body.payment?.id ?? null,
    externalReference: body.payment?.externalReference ?? null,
  });

  const hasPayment = !!body.payment;

  if (hasPayment && !body.payment?.id) {
    console.warn("[AsaasWebhookRoute][process] Payment sem ID - ignorando");
    return;
  }

  const paymentRepository = new PaymentRepository();
  const paymentValidationService = new PaymentValidationService(paymentRepository);
  const paymentValidationUseCase = new PaymentValidationUseCase(paymentValidationService);

  const webhookPayload = (hasPayment ? body.payment : body.subscription) as
    | AsaasPayment
    | AsaasSubscription
    | undefined;

  let isPaid = false;

  if (webhookPayload) {
    const paymentValidationOutput = await paymentValidationUseCase.processWebhook({
      event: body.event ?? "",
      payment: webhookPayload,
      // Achado P1 (thread PRRT_...YP_y): a conta já está resolvida aqui e
      // era descartada neste boundary — o SUBSCRIPTION_CREATED/UPDATED
      // legado acabava gravando um `sub_` da conta legacy rotulado como
      // `primary` pelo default do schema.
      account,
    });

    const result =
      (paymentValidationOutput.result as PaymentValidationResult | null) ?? null;
    isPaid = result?.isPaid === true;

    console.info("[AsaasWebhookRoute][process] payment validation", {
      eventId,
      isValid: paymentValidationOutput.isValid,
      isPaid,
    });
  } else {
    console.warn("[AsaasWebhookRoute][process] payload sem payment/subscription", { eventId });
  }

  if (body?.payment?.id) {
    const paymentId = body.payment.id;
    const externalReference =
      body.payment.externalReference || body.subscription?.externalReference;
    const paymentStatus = body.payment.status;
    const checkoutSessionId = body.payment.checkoutSession;

    try {
      const { backofficeAdhesionUseCase } = await import(
        "@/app/api/useCases/backofficeAdhesion/BackofficeAdhesionUseCase"
      );
      const adhesionOutput = await backofficeAdhesionUseCase.processPaymentWebhook(
        body.event ?? "",
        body.payment,
        account,
        { deferEmailDelivery: true }
      );

      console.info("[AsaasWebhookRoute][process][BackofficeAdhesion]", {
        eventId,
        isValid: adhesionOutput.isValid,
        result: adhesionOutput.result,
      });
    } catch (error) {
      rethrowIfPrerenderInterrupted(error);
      console.error("[AsaasWebhookRoute][process][BackofficeAdhesion]", { eventId, error });
    }

    let isOperatorPayment = false;
    let isPendingActionPayment = false;

    if (checkoutSessionId) {
      try {
        const { prisma } = await import("@/app/api/infra/data/prisma");
        // Achado cursor[bot] (PR #1137, round 10): checkoutSessionId
        // colide entre contas (C33) igual paymentId — sem o filtro por
        // account aqui, o gate podia marcar isOperatorPayment=true com a
        // linha da OUTRA conta; processOperatorCheckoutPaid (que já filtra
        // por account desde o round 7) então não achava nada,
        // "Operador pendente não encontrado" era engolido como no-op
        // conhecido (allowlist), e o fallback por externalReference nunca
        // rodava porque isOperatorPayment já estava true — cliente pagou,
        // não recebeu, sem retry.
        const pendingOperator = await prisma.pendingOperator.findFirst({
          where: { paymentId: checkoutSessionId, asaasAccount: account },
        });

        isOperatorPayment = !!pendingOperator;

        // Mesmo achado para PendingAction — filtra por account antes de
        // suprimir o fallback por externalReference.
        const pendingAction = await prisma.pendingAction.findFirst({
          where: { checkoutId: checkoutSessionId, status: "pending", asaasAccount: account },
        });

        isPendingActionPayment = !!pendingAction;
      } catch (error) {
        rethrowIfPrerenderInterrupted(error);
        console.error("[AsaasWebhookRoute][process] pendingOperator lookup failed", {
          eventId,
          error,
        });
      }
    }

    if (isOperatorPayment && (isPaid || paymentStatus === "CONFIRMED")) {
      try {
        const { checkoutAsaasUseCase } = await import(
          "@/app/api/useCases/subscriptions/CheckoutAsaasUseCase"
        );
        const operatorResult = await checkoutAsaasUseCase.processOperatorCheckoutPaid(
          checkoutSessionId!,
          paymentId,
          account
        );

        if (!operatorResult.isValid) {
          console.error("[AsaasWebhookRoute][process] operator checkout failed", {
            eventId,
            errorMessages: operatorResult.errorMessages,
            paymentId,
            externalReference,
          });

          // E4 (C22) + achado cursor[bot]: qualquer falha que não seja um
          // no-op legítimo conhecido é o modo "cliente pagou e nada foi
          // entregue" — não pode ficar só no log. Propagar aqui faz o evento
          // inteiro cair no outbox/retry que já existe em nível de evento
          // (AsaasWebhookEvent + fila + cron de retry), em vez de um
          // Output(false) descartado silenciosamente.
          const isKnownNoOp = operatorResult.errorMessages.some((message) =>
            NON_RETRYABLE_OPERATOR_CHECKOUT_OUTCOMES.some((noOp) => message.includes(noOp))
          );
          if (!isKnownNoOp) {
            throw new Error(
              `[processOperatorCheckoutPaid] falha não idempotente para checkoutSessionId=${checkoutSessionId} ` +
                `paymentId=${paymentId}: ${operatorResult.errorMessages.join("; ")}`
            );
          }
        }
      } catch (error) {
        rethrowIfPrerenderInterrupted(error);
        console.error("[AsaasWebhookRoute][process] operator checkout error", { eventId, error });
        throw error;
      }
    }

    if (isPendingActionPayment && (isPaid || paymentStatus === "CONFIRMED")) {
      try {
        const { pendingActionUseCase } = await import(
          "@/app/api/useCases/pendingActions/PendingActionUseCase"
        );
        const actionResult = await pendingActionUseCase.applyPendingActionByCheckout(
          checkoutSessionId!,
          account,
          paymentId
        );

        if (!actionResult.isValid) {
          console.error("[AsaasWebhookRoute][process] pending action checkout failed", {
            eventId,
            errorMessages: actionResult.errorMessages,
          });
        }
      } catch (error) {
        rethrowIfPrerenderInterrupted(error);
        console.error("[AsaasWebhookRoute][process] pending action checkout error", {
          eventId,
          error,
        });
      }
    }

    const isPendingActionRef =
      !!externalReference && externalReference.startsWith("pending-action-");
    if (!isPendingActionPayment && isPendingActionRef && (isPaid || paymentStatus === "CONFIRMED")) {
      try {
        const { pendingActionUseCase } = await import(
          "@/app/api/useCases/pendingActions/PendingActionUseCase"
        );
        const actionResult = await pendingActionUseCase.applyPendingActionByPaymentId(paymentId, account);

        if (!actionResult.isValid) {
          console.error("[AsaasWebhookRoute][process] pending action payment failed", {
            eventId,
            errorMessages: actionResult.errorMessages,
          });
        } else {
          const { emitPurchaseConfirmedNotification } = await import(
            "@/app/api/useCases/backofficeEventNotifier/notifyPurchaseConfirmedSafe"
          );
          await emitPurchaseConfirmedNotification({
            saleOrigin: "pending_action",
            saleId: externalReference ?? paymentId,
            paymentId,
            buyerName: "Cliente Corretor Studio",
            buyerEmail: "",
            planName: "Ação pendente / Upgrade",
            amountCents:
              body.payment.value != null ? Math.round(Number(body.payment.value) * 100) : null,
            paymentMethod: body.payment.billingType ?? "PIX",
            provider: "ASAAS",
            confirmedAt: new Date(),
          });
        }
      } catch (error) {
        rethrowIfPrerenderInterrupted(error);
        console.error("[AsaasWebhookRoute][process] pending action payment error", {
          eventId,
          error,
        });
      }
    }

    const isPendingOperatorRef =
      !!externalReference && externalReference.startsWith("pending-operator-");
    if (!isOperatorPayment && isPendingOperatorRef && isPaid) {
      try {
        const { subscriptionUpgradeUseCase } = await import(
          "@/app/api/useCases/subscriptions/SubscriptionUpgradeUseCase"
        );
        // Achado cursor[bot] (PR #1137): a conta do evento acompanha o
        // paymentId — sem ela, uma colisão C33 podia selecionar o
        // PendingOperator da outra conta e provisionar o manager errado.
        const operatorResult =
          await subscriptionUpgradeUseCase.confirmPaymentAndCreateOperator(paymentId, account);

        if (!operatorResult.isValid) {
          console.error("[AsaasWebhookRoute][process] operator externalRef failed", {
            eventId,
            errorMessages: operatorResult.errorMessages,
            paymentId,
            externalReference,
          });
        }
      } catch (error) {
        rethrowIfPrerenderInterrupted(error);
        console.error("[AsaasWebhookRoute][process] operator externalRef error", {
          eventId,
          error,
        });
      }
    }

    const isPlatformPurchaseRef =
      !!externalReference && externalReference.startsWith("platform-purchase-");
    if (isPlatformPurchaseRef && (isPaid || paymentStatus === "CONFIRMED")) {
      try {
        const { platformCheckoutUseCase } = await import(
          "@/app/api/useCases/platformCheckout/PlatformCheckoutUseCase"
        );
        const purchaseResult = await platformCheckoutUseCase.applyPaidPurchase({
          externalReference,
          asaasPaymentId: paymentId,
          account,
        });

        if (!purchaseResult.isValid) {
          console.error("[AsaasWebhookRoute][process] platform purchase failed", {
            eventId,
            errorMessages: purchaseResult.errorMessages,
            paymentId,
            externalReference,
          });
        } else {
          console.info("[AsaasWebhookRoute][process] platform purchase applied", {
            eventId,
            paymentId,
            externalReference,
            successMessages: purchaseResult.successMessages,
          });

          const details = purchaseResult.result as
            | {
                purchaseType?: string;
                checkoutId?: string;
                productSlug?: string;
                amount?: number;
                billingType?: string | null;
                description?: string | null;
              }
            | null
            | undefined;

          const { emitPurchaseConfirmedNotification } = await import(
            "@/app/api/useCases/backofficeEventNotifier/notifyPurchaseConfirmedSafe"
          );
          await emitPurchaseConfirmedNotification({
            saleOrigin: "platform_purchase",
            saleId: details?.checkoutId ?? externalReference ?? paymentId,
            paymentId,
            buyerName: "Cliente Corretor Studio",
            buyerEmail: "",
            planName: details?.description || details?.productSlug || details?.purchaseType || "Add-on",
            amountCents: typeof details?.amount === "number" ? Math.round(details.amount * 100) : null,
            paymentMethod: details?.billingType ?? "ASAAS",
            provider: "ASAAS",
            confirmedAt: new Date(),
          });

          if (details?.purchaseType === "feature_addon" || details?.purchaseType === "email_credits") {
            const { emitAddonPurchasedNotification } = await import(
              "@/app/api/useCases/backofficeEventNotifier/notifyAddonPurchasedSafe"
            );
            await emitAddonPurchasedNotification({
              saleOrigin: "platform_purchase",
              saleId: details?.checkoutId ?? externalReference ?? paymentId,
              paymentId,
              buyerName: "Cliente Corretor Studio",
              buyerEmail: "",
              addonName:
                details?.purchaseType === "feature_addon"
                  ? "WhatsApp Studio"
                  : (details?.description || details?.productSlug || "Créditos de e-mail"),
              productSlug: details?.productSlug ?? details?.purchaseType ?? "addon",
              amountCents: typeof details?.amount === "number" ? Math.round(details.amount * 100) : null,
              paymentMethod: details?.billingType ?? "ASAAS",
              provider: "ASAAS",
              confirmedAt: new Date(),
            });
          }

          if (details?.purchaseType === "email_credits") {
            const { applyEmailCreditsPaidPurchaseUseCase } = await import(
              "@/app/api/useCases/email/ApplyEmailCreditsPaidPurchaseUseCase"
            );
            const creditResult = await applyEmailCreditsPaidPurchaseUseCase.apply({
              paymentId,
              externalReference,
              checkoutId: details.checkoutId,
              productSlug: details.productSlug,
              account,
            });
            console.info("[AsaasWebhookRoute][process][EmailCredits]", {
              eventId,
              handled: creditResult.handled,
              applied: creditResult.applied,
              alreadyApplied: creditResult.alreadyApplied,
              teamId: creditResult.teamId ?? null,
              plan: creditResult.plan ?? null,
            });
          }

          if (details?.purchaseType === "feature_addon") {
            const { applyFeatureAddonPaidPurchaseUseCase } = await import(
              "@/app/api/useCases/whatsappStudio/ApplyFeatureAddonPaidPurchaseUseCase"
            );
            const addonResult = await applyFeatureAddonPaidPurchaseUseCase.apply({
              paymentId,
              externalReference,
              checkoutId: details.checkoutId,
              account,
            });
            console.info("[AsaasWebhookRoute][process][FeatureAddon]", {
              eventId,
              handled: addonResult.handled,
              applied: addonResult.applied,
              alreadyApplied: addonResult.alreadyApplied,
              teamId: addonResult.teamId ?? null,
              featureSlug: addonResult.featureSlug ?? null,
            });
          }
        }
      } catch (error) {
        rethrowIfPrerenderInterrupted(error);
        console.error("[AsaasWebhookRoute][process] platform purchase error", {
          eventId,
          error,
        });
      }
    }

    // G3 de [[50 — Backoffice de Cobrança — Backend]] E6: a ordem de
    // alteração de assinatura só transiciona para `applied` (e só aí muda
    // entitlement) quando este evento confirma a liquidação — nunca no
    // create()/generatePayment(). Idempotente por externalReference = id
    // da ordem; reprocessar o mesmo evento não reaplica (ver
    // BackofficeSubscriptionChangeOrderUseCase.applyPaidChangeOrder).
    const isSubscriptionChangeOrderRef =
      !!externalReference && externalReference.startsWith("subscription-change-order-");
    if (isSubscriptionChangeOrderRef && (isPaid || paymentStatus === "CONFIRMED")) {
      try {
        const { backofficeSubscriptionChangeOrderUseCase } = await import(
          "@/app/api/useCases/backoffice/BackofficeSubscriptionChangeOrderUseCase"
        );
        const applyResult = await backofficeSubscriptionChangeOrderUseCase.applyPaidChangeOrder({
          externalReference,
          asaasPaymentId: paymentId,
          account,
        });

        if (!applyResult.isValid) {
          console.error("[AsaasWebhookRoute][process] subscription change order apply failed", {
            eventId,
            errorMessages: applyResult.errorMessages,
            paymentId,
            externalReference,
          });
        } else {
          const { emitPurchaseConfirmedNotification } = await import(
            "@/app/api/useCases/backofficeEventNotifier/notifyPurchaseConfirmedSafe"
          );
          const changeOrderAmount =
            (applyResult.result as { targetAmount?: unknown; amount?: unknown } | null)?.targetAmount ??
            (applyResult.result as { amount?: unknown } | null)?.amount ??
            body.payment.value;
          await emitPurchaseConfirmedNotification({
            saleOrigin: "subscription_change_order",
            saleId: externalReference ?? paymentId,
            paymentId,
            buyerName: "Cliente Corretor Studio",
            buyerEmail: "",
            planName: "Alteração de assinatura",
            amountCents:
              changeOrderAmount != null && Number.isFinite(Number(changeOrderAmount))
                ? Math.round(Number(changeOrderAmount) * 100)
                : null,
            paymentMethod: body.payment.billingType ?? "PIX",
            provider: "ASAAS",
            confirmedAt: new Date(),
          });
        }
      } catch (error) {
        rethrowIfPrerenderInterrupted(error);
        console.error("[AsaasWebhookRoute][process] subscription change order apply error", {
          eventId,
          error,
        });
      }
    }
  }

  const checkoutIntentPayment =
    typeof body?.payment?.externalReference === "string" &&
    body.payment.externalReference.startsWith("billing-intent:");

  const subscriptionPayment = body?.payment;
  if (isPaid && subscriptionPayment && (subscriptionPayment.subscription || checkoutIntentPayment)) {
    try {
      const { checkoutAsaasUseCase } = await import(
        "@/app/api/useCases/subscriptions/CheckoutAsaasUseCase"
      );
      const activationResult = await checkoutAsaasUseCase.processCheckoutPaid(subscriptionPayment.id!, account);

      if (!activationResult.isValid) {
        console.error("[AsaasWebhookRoute][process] subscription activation failed", {
          eventId,
          subscriptionId: subscriptionPayment.subscription ?? null,
          externalReference: subscriptionPayment.externalReference ?? null,
        });
        throw new Error(activationResult.errorMessages?.[0] ?? "Falha ao ativar assinatura do checkout")
      }
    } catch (error) {
      rethrowIfPrerenderInterrupted(error);
      console.error("[AsaasWebhookRoute][process] subscription activation error", { eventId, error });
      throw error;
    }
  }

  if (body.event === "SUBSCRIPTION_CREATED" || body.event === "SUBSCRIPTION_UPDATED") {
    const subscription = body.subscription;

    if (subscription?.id && subscription?.customer) {
      try {
        const { prisma } = await import("@/app/api/infra/data/prisma");
        // C33 (E4): filtra pela conta do evento — sem isso um cus_ colidindo
        // entre as duas contas aplicaria a assinatura no profile errado.
        const manager = await prisma.profile.findFirst({
          where: {
            asaasCustomerId: subscription.customer,
            asaasCustomerAccount: account,
            role: "manager",
          },
        });

        if (manager) {
          const nextDueDate = parseBrazilianDate(subscription.nextDueDate ?? "");
          const updateData: {
            asaasSubscriptionId: string;
            asaasSubscriptionAccount: AsaasAccountId;
            subscriptionCycle: string;
            subscriptionNextDueDate?: Date;
          } = {
            asaasSubscriptionId: subscription.id,
            asaasSubscriptionAccount: account,
            subscriptionCycle: subscription.cycle || "MONTHLY",
          };

          if (nextDueDate) {
            updateData.subscriptionNextDueDate = nextDueDate;
          }

          await prisma.profile.update({
            where: { id: manager.id },
            data: updateData,
          });

          invalidateAccountAccessStatusCache({ accountMasterId: manager.id });
        } else {
          console.warn("[AsaasWebhookRoute][process] manager not found", {
            eventId,
            customerId: subscription.customer,
          });
        }
      } catch (error) {
        rethrowIfPrerenderInterrupted(error);
        console.error("[AsaasWebhookRoute][process] subscription sync error", { eventId, error });
      }
    }
  }

  const subscriptionStatusChangeEvents = [
    "SUBSCRIPTION_CREATED",
    "SUBSCRIPTION_UPDATED",
    "SUBSCRIPTION_INACTIVATED",
    "SUBSCRIPTION_DELETED",
  ];

  if (subscriptionStatusChangeEvents.includes(body.event ?? "") && body.subscription?.customer) {
    try {
      const { prisma } = await import("@/app/api/infra/data/prisma");
      // C33 (E4): mesma razão do lookup acima — filtra pela conta do evento.
      const manager = await prisma.profile.findFirst({
        where: {
          asaasCustomerId: body.subscription.customer,
          asaasCustomerAccount: account,
          role: "manager",
        },
      });

      if (manager) {
        invalidateAccountAccessStatusCache({ accountMasterId: manager.id });
      } else {
        console.warn("[AsaasWebhookRoute][process] manager not found for status invalidation", {
          eventId,
          customerId: body.subscription.customer,
        });
      }
    } catch (error) {
      rethrowIfPrerenderInterrupted(error);
      console.error("[AsaasWebhookRoute][process] subscription status invalidation error", {
        eventId,
        error,
      });
    }
  }

  if (isPaid && body?.payment?.subscription) {
    const subscriptionId = body.payment.subscription;

    try {
      const notifyUrl = getFullUrl(`/api/v1/subscriptions/${subscriptionId}/notify-payment`);

      fetch(notifyUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentId: body.payment.id,
          status: body.payment.status,
          timestamp: Date.now(),
        }),
      }).catch((error) => {
        console.error("[AsaasWebhookRoute][process] frontend notify failed", { eventId, error });
      });
    } catch (error) {
      rethrowIfPrerenderInterrupted(error);
      console.error("[AsaasWebhookRoute][process] frontend notify error", { eventId, error });
    }
  }

  if (
    (body.event === "PAYMENT_RECEIVED" || body.event === "PAYMENT_CONFIRMED") &&
    body.payment?.id
  ) {
    try {
      const { BackofficePaymentRepository } = await import(
        "@/app/api/infra/data/repositories/backoffice/PaymentRepository/BackofficePaymentRepository"
      );
      const backofficePaymentRepo = new BackofficePaymentRepository();
      const existing = await backofficePaymentRepo.findByAsaasPaymentId(body.payment.id, account);
      if (existing) {
        await backofficePaymentRepo.updateStatus(existing.id, body.payment.status ?? "", {
          invoiceUrl: body.payment.invoiceUrl ?? existing.invoiceUrl ?? undefined,
        });
      }
    } catch (error) {
      console.error("[AsaasWebhookRoute][process][BackofficePayment]", { eventId, error });
    }
  }

  console.info("[AsaasWebhookRoute][process] done", {
    eventId,
    durationMs: Date.now() - startedAt,
  });
}
