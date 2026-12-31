import { parseEmailCreditsPlanFromProductSlug } from "@/lib/email/email-credit-plans"
import { normalizeAvailableBillingTypes } from "@/lib/payment-methods/availability-client"
import {
  WHATSAPP_STUDIO_MONTHLY_PRICE,
  resolveAddonCycleLabel,
  resolveCycleMonths,
  type AddonBillingCycle,
} from "@/lib/whatsapp-studio/addon-cycles"
import type { AddOnCheckoutData } from "../context/AddOnCheckoutTypes"

export type PlatformCheckoutApiResult = {
  checkoutId: string
  purchaseId: string
  productSlug: string
  purchaseType: string
  status: string
  billingType: string | null
  amount: number
  quantity: number | null
  description: string | null
  teamId: string | null
  metadata?: unknown
  availableBillingTypes?: unknown
  cardCheckout?: { provider: string; publicKey: string } | null
}

const PLAN_LABELS: Record<string, string> = {
  starter: "Starter",
  plus: "Plus",
  pro: "Pro",
  upgrade: "Upgrade",
  business: "Business",
}

function emptyBillingDefaults(): AddOnCheckoutData["defaultBillingData"] {
  return {
    fullName: "",
    email: "",
    phone: "",
    cpfCnpj: "",
    postalCode: "",
    address: "",
    addressNumber: "",
    neighborhood: "",
    complement: "",
    city: "",
    state: "",
  }
}

export function mapPlatformPurchaseToCheckoutData(
  purchase: PlatformCheckoutApiResult
): AddOnCheckoutData {
  const billingType =
    purchase.billingType === "CREDIT_CARD" ? "CREDIT_CARD" : "PIX"
  const isPaid = purchase.status === "paid"
  const metadata =
    purchase.metadata && typeof purchase.metadata === "object"
      ? (purchase.metadata as Record<string, unknown>)
      : {}
  const teamLabel =
    typeof metadata.teamName === "string" && metadata.teamName.trim()
      ? metadata.teamName.trim()
      : purchase.teamId
        ? "Time selecionado"
        : null

  if (purchase.purchaseType === "feature_addon") {
    const rawCycle = typeof metadata.billingCycle === "string" ? metadata.billingCycle : "monthly"
    const billingCycle: AddonBillingCycle =
      rawCycle === "monthly" ||
      rawCycle === "quarterly" ||
      rawCycle === "semiannual" ||
      rawCycle === "annual"
        ? rawCycle
        : "monthly"
    const cycleMonths = resolveCycleMonths(billingCycle)
    const selectedMonths =
      typeof metadata.selectedMonths === "number" &&
      Number.isFinite(metadata.selectedMonths) &&
      metadata.selectedMonths >= 1
        ? Math.trunc(metadata.selectedMonths)
        : typeof purchase.quantity === "number" && purchase.quantity >= 1
          ? Math.trunc(purchase.quantity)
          : cycleMonths
    const maxMonths =
      typeof metadata.maxMonths === "number" &&
      Number.isFinite(metadata.maxMonths) &&
      metadata.maxMonths >= selectedMonths
        ? Math.trunc(metadata.maxMonths)
        : Math.max(selectedMonths, cycleMonths)
    const monthlyPrice =
      typeof metadata.monthlyPrice === "number" && Number.isFinite(metadata.monthlyPrice)
        ? metadata.monthlyPrice
        : WHATSAPP_STUDIO_MONTHLY_PRICE
    const billingCycleLabel =
      selectedMonths === 1 ? "1 mês" : `${selectedMonths} meses`

    return {
      pendingActionId: purchase.purchaseId || purchase.checkoutId,
      paymentId: null,
      presetBillingType: billingType,
      availableBillingTypes: normalizeAvailableBillingTypes(purchase.availableBillingTypes),
      cardCheckout: purchase.cardCheckout ?? null,
      addonType: "team",
      addonLabel: "WhatsApp Studio",
      addonDetail: teamLabel ?? "Time selecionado",
      pricing: {
        monthlyPrice,
        remainingMonths: selectedMonths,
        totalCharge: purchase.amount,
        maxInstallments: 1,
      },
      status: isPaid ? "applied" : "pending",
      masterName: "",
      alreadyPaid: isPaid,
      defaultBillingData: emptyBillingDefaults(),
      checkoutSource: "platform_purchase",
      purchaseType: purchase.purchaseType,
      productSlug: purchase.productSlug,
      billingCycle,
      billingCycleLabel,
      selectedMonths,
      maxMonths,
      activationHint:
        "Após a confirmação do pagamento, o WhatsApp Studio é liberado automaticamente para o time selecionado.",
    }
  }

  const plan = parseEmailCreditsPlanFromProductSlug(purchase.productSlug)
  const planLabel = plan ? PLAN_LABELS[plan] ?? purchase.productSlug : purchase.productSlug
  const credits = purchase.quantity ?? 0

  return {
    pendingActionId: purchase.purchaseId || purchase.checkoutId,
    paymentId: null,
    presetBillingType: billingType,
    availableBillingTypes: normalizeAvailableBillingTypes(purchase.availableBillingTypes),
    cardCheckout: purchase.cardCheckout ?? null,
    addonType: "user",
    addonLabel: planLabel,
    addonDetail: [
      credits > 0 ? `${credits.toLocaleString("pt-BR")} créditos/mês` : null,
      teamLabel,
    ]
      .filter(Boolean)
      .join(" · "),
    pricing: {
      monthlyPrice: purchase.amount,
      remainingMonths: 1,
      totalCharge: purchase.amount,
      maxInstallments: 1,
    },
    status: isPaid ? "applied" : "pending",
    masterName: "",
    alreadyPaid: isPaid,
    defaultBillingData: emptyBillingDefaults(),
    checkoutSource: "platform_purchase",
    purchaseType: purchase.purchaseType,
    productSlug: purchase.productSlug,
    activationHint:
      "Após a confirmação do pagamento, os créditos são aplicados automaticamente em até 5 minutos.",
  }
}
