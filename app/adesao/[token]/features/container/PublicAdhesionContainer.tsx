"use client"

import { useEffect, useMemo } from "react"

import { toast } from "@/components/smoothui/toast"
import { SelfCheckoutAddons } from "@/app/checkout/features/components/SelfCheckoutAddons"
import type { SelfCheckoutCycleOption } from "@/lib/self-checkout/contracts"

import { PublicCheckoutFlow } from "@/components/public-checkout/PublicCheckoutFlow"
import type { CheckoutPaymentProvider } from "@/components/public-checkout/providerBranding"
import type {
  PublicCheckoutDetails,
  PublicCheckoutPaymentView,
  PublicCheckoutPayerPrefill,
} from "@/components/public-checkout/publicCheckoutTypes"
import { Skeleton } from "@/components/reui/skeleton"
import { usePublicAdhesion } from "../context/PublicAdhesionHook"
import { SelfCheckoutPaymentContainer } from "./SelfCheckoutPaymentContainer"
import type { PublicAdhesionCheckoutInput } from "../context/PublicAdhesionTypes"

const ATTEMPT_STORAGE_PREFIX = "public-adhesion-attempt-start:"

function formatCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value)
}

function formatDate(value: Date): string {
  return new Intl.DateTimeFormat("pt-BR").format(value)
}

function addMonths(date: Date, months: number): Date {
  const next = new Date(date)
  next.setMonth(next.getMonth() + months)
  return next
}

function getAttemptStorageKey(token: string): string {
  return `${ATTEMPT_STORAGE_PREFIX}${token}`
}

/**
 * Adesões do auto-checkout (`/checkout`) têm a própria tela de pagamento; as demais (links criados
 * pelo cadastro administrativo) seguem no fluxo compartilhado de sempre.
 */
export function PublicAdhesionContainer() {
  const { details, isLoading } = usePublicAdhesion()
  if (isLoading && !details) return <PublicAdhesionLoadingScreen />
  if (details?.isSelfCheckout) return <SelfCheckoutPaymentContainer />
  return <SharedPublicAdhesionContainer />
}

function PublicAdhesionLoadingScreen() {
  return (
    <main className="min-h-screen bg-background p-6">
      <div className="mx-auto flex max-w-6xl flex-col gap-4">
        <Skeleton className="h-10 w-72" />
        <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
          <Skeleton className="h-[560px]" />
          <Skeleton className="h-[360px]" />
        </div>
      </div>
    </main>
  )
}

function SharedPublicAdhesionContainer() {
  const {
    token,
    details,
    payment,
    isLoading,
    isSubmitting,
    isUpdatingExtras,
    error,
    submitCheckout,
    updateExtras,
    refreshPaymentStatus,
  } = usePublicAdhesion()

  useEffect(() => {
    if (!error) return
  }, [error])

  const mappedDetails = useMemo<PublicCheckoutDetails | null>(() => {
    if (!details) return null

    const preset = details.billingType ?? "PIX"
    const cycleMonths = details.cycleMonths ?? 1
    const paidAt = details.paidAt ? new Date(details.paidAt) : null
    const createdAt = details.createdAt ? new Date(details.createdAt) : null
    const startDate = paidAt ?? createdAt
    const dueDate = startDate ? addMonths(startDate, cycleMonths) : null
    const extrasMonthly =
      (details.monthlyExtraTeamsAmount ?? 0) + (details.monthlyExtraUsersAmount ?? 0)
    const selectedMonthlyTotal =
      preset === "CREDIT_CARD"
        ? details.creditCardMonthlyTotalAmount ?? details.monthlyTotalAmount ?? 0
        : details.pixMonthlyTotalAmount ?? details.monthlyTotalAmount ?? 0
    const selectedBaseMonthly = Math.max(0, selectedMonthlyTotal - extrasMonthly)

    const cardOffered = details.availableBillingTypes.includes("CREDIT_CARD")
    const cardInstallments = Math.max(1, details.maxCardInstallments ?? details.maxInstallments ?? 1)
    const planPaymentDetail =
      cardOffered && cardInstallments > 1
        ? `à vista no PIX, ou ${cardInstallments}x de ${formatCurrency(details.productCardTotalAmount / cardInstallments)} no cartão`
        : "à vista no PIX"
    const usersPeriodTotal =
      details.extraUserMonthlyPrice != null
        ? details.extraUserMonthlyPrice * details.extraUsers * cycleMonths
        : (details.monthlyExtraUsersAmount ?? 0) * cycleMonths
    const teamsPeriodTotal =
      details.extraTeamMonthlyPrice != null
        ? details.extraTeamMonthlyPrice * details.extraTeams
        : (details.monthlyExtraTeamsAmount ?? 0) * cycleMonths

    const invoiceItems = [
      {
        icon: "master" as const,
        title: details.productName ?? "Acesso Master",
        description: details.productName
          ? `Plano ${details.cycleLabel}`
          : "Plano principal do Corretor Studio",
        quantity: 1,
        unitAmountMonthly: selectedBaseMonthly,
        totalAmountMonthly: selectedBaseMonthly,
        amountLabel: formatCurrency(details.productPixTotalAmount),
        detail: planPaymentDetail,
      },
      ...(details.extraUsers > 0
        ? [
            {
              icon: "users" as const,
              title: "Usuário adicional",
              description: "Cota pré-paga para adicionar usuários na conta",
              quantity: details.extraUsers,
              unitAmountMonthly:
                details.extraUsers > 0
                  ? (details.monthlyExtraUsersAmount ?? 0) / details.extraUsers
                  : 0,
              totalAmountMonthly: details.monthlyExtraUsersAmount ?? 0,
              amountLabel: formatCurrency(usersPeriodTotal),
              detail:
                details.extraUserMonthlyPrice != null
                  ? `${formatCurrency(details.extraUserMonthlyPrice)} por usuário por mês × ${cycleMonths} meses`
                  : undefined,
            },
          ]
        : []),
      ...(details.extraTeams > 0
        ? [
            {
              icon: "team" as const,
              title: "Time adicional",
              description: "Cota pré-paga para criar times além do time principal",
              quantity: details.extraTeams,
              unitAmountMonthly:
                details.extraTeams > 0
                  ? (details.monthlyExtraTeamsAmount ?? 0) / details.extraTeams
                  : 0,
              totalAmountMonthly: details.monthlyExtraTeamsAmount ?? 0,
              amountLabel: formatCurrency(teamsPeriodTotal),
              detail:
                details.extraTeamMonthlyPrice != null
                  ? `${formatCurrency(details.extraTeamMonthlyPrice)} por time no período`
                  : undefined,
            },
          ]
        : []),
    ]

    const totalDueNow =
      details.chargeAmount > 0
        ? details.chargeAmount
        : preset === "CREDIT_CARD"
          ? details.creditCardTotalAmount ?? 0
          : details.pixTotalAmount ?? 0
    const monthlyTotal =
      selectedMonthlyTotal

    const compositionRows = [
      ...invoiceItems.map((item) => ({
        label: `${item.title} (${item.quantity}x)`,
        value: formatCurrency(item.totalAmountMonthly),
      })),
      { label: "Total Mensal", value: `${formatCurrency(monthlyTotal)} / mês`, emphasize: true },
    ]

    return {
      presetBillingType: preset,
      // Parcela vencida de adesão já ativada: o total exibido é o que será cobrado agora, nos dois métodos.
      billingTypePrices: {
        PIX: {
          monthly: details.pixMonthlyTotalAmount ?? 0,
          total: details.installmentCharge ? details.chargeAmount : details.pixTotalAmount ?? 0,
        },
        CREDIT_CARD: {
          monthly: details.creditCardMonthlyTotalAmount ?? 0,
          total: details.installmentCharge ? details.chargeAmount : details.creditCardTotalAmount ?? 0,
        },
      },
      productTotals: {
        PIX: details.productPixTotalAmount ?? 0,
        CREDIT_CARD: details.productCardTotalAmount ?? 0,
      },
      title: `Contrate o ${details.productName ?? "Corretor Studio"}`,
      subtitle: "Pague por PIX ou cartão e receba o acesso por e-mail.",
      includedTitle: "Inclui 1 usuário e 1 time",
      includedSubtitle: `Acesso completo ao CRM por ${cycleMonths} mes${cycleMonths === 1 ? "" : "es"}`,
      includedBadges: [
        ...(details.extraUsers > 0 ? [`+${details.extraUsers} ${details.extraUsers === 1 ? "usuário" : "usuários"}`] : []),
        ...(details.extraTeams > 0 ? [`+${details.extraTeams} ${details.extraTeams === 1 ? "time" : "times"}`] : []),
      ],
      compositionTitle: "COMPOSIÇÃO DO PLANO",
      compositionRows,
      invoiceItems,
      invoiceSummary: {
        monthlyTotal,
        cycleMonths,
        totalDueNow,
        billingHint: preset === "CREDIT_CARD" ? "Cartão de crédito" : "PIX",
      },
      monthlyTotalLabel: "Total Mensal",
      monthlyTotalValue: `${formatCurrency(monthlyTotal)} / mês`,
      totalTitle: `TOTAL ${details.cycleLabel.toUpperCase()}`,
      totalSubtitle: `${cycleMonths} meses de acesso`,
      totalValue: formatCurrency(totalDueNow),
      totalHint:
        preset === "CREDIT_CARD"
          ? details.installmentSplitMode === "CUSTOM" && details.installmentSchedule.length > 0
            ? `cronograma: ${details.installmentSchedule.map((value) => formatCurrency(value)).join(" + ")}`
            : `em até ${Math.max(1, details.maxCardInstallments ?? details.maxInstallments ?? 1)}x no cartão`
          : "via PIX",
      installmentSplitMode: details.installmentSplitMode,
      installmentSchedule: details.installmentSchedule,
      startLabel: "Início",
      startValue: startDate ? formatDate(startDate) : "—",
      dueLabel: "Vencimento",
      dueValue: dueDate ? formatDate(dueDate) : "—",
      issuedLabel: "Vendido por Corretor Studio",
      issuedValue: formatDate(new Date()),
    }
  }, [details])

  const mappedPayment = useMemo<PublicCheckoutPaymentView | null>(() => {
    if (!mappedDetails || !payment) return null

    const normalizedStatus =
      payment.status === "canceled"
        ? "canceled"
        : payment.status === "expired"
          ? "expired"
          : payment.status === "overdue"
            ? "overdue"
            : payment.status === "paid"
              ? "paid"
              : "pending"

    return {
      status: normalizedStatus,
      billingType:
        payment.billingType === "PIX" || payment.billingType === "CREDIT_CARD"
          ? payment.billingType
          : mappedDetails.presetBillingType,
      amountLabel: "Valor",
      amountValue: formatCurrency(payment.amount ?? 0),
      invoiceUrl: payment.invoiceUrl ?? null,
      pix: payment.pix ?? null,
    }
  }, [mappedDetails, payment])

  const prefill = useMemo<PublicCheckoutPayerPrefill>(() => {
    return {
      fullName: details?.fullName ?? "",
      email: details?.email ?? "",
      phone: details?.phone ?? "",
      cpfCnpj: details?.cpfCnpj ?? "",
      postalCode: "",
      address: "",
      addressNumber: "",
      neighborhood: "",
      complement: "",
      city: "",
      state: "",
    }
  }, [details])

  // Teto do cartão, mesmo com PIX pré-selecionado: o lead pode trocar de forma de pagamento e o
  // fluxo só aplica este teto quando o cartão está escolhido.
  const maxInstallments =
    mappedDetails?.installmentSplitMode === "CUSTOM"
      ? Math.max(1, mappedDetails.installmentSchedule?.length ?? 1)
      : details?.maxCardInstallments ?? details?.maxInstallments ?? 1

  // Usuários e times adicionais: o lead escolhe aqui e o servidor recalcula o valor pelo cadastro.
  const extrasOption = useMemo<SelfCheckoutCycleOption | null>(() => {
    if (!details?.canEditExtras) return null
    return {
      cycle: details.cycle,
      label: details.cycleLabel,
      pixTotal: details.pixTotalAmount,
      monthlyEquivalent: details.pixMonthlyTotalAmount,
      months: details.cycleMonths,
      ...(details.extraUserMonthlyPrice != null ? { extraUserMonthlyPrice: details.extraUserMonthlyPrice } : {}),
      ...(details.extraTeamMonthlyPrice != null ? { extraTeamMonthlyPrice: details.extraTeamMonthlyPrice } : {}),
    }
  }, [details])

  const planExtras = extrasOption ? (
    <SelfCheckoutAddons
      option={extrasOption}
      extraUsers={details?.extraUsers ?? 0}
      extraTeams={details?.extraTeams ?? 0}
      disabled={isUpdatingExtras || isSubmitting}
      onChange={(kind, quantity) => {
        const next = {
          extraUsers: kind === "extraUsers" ? quantity : details?.extraUsers ?? 0,
          extraTeams: kind === "extraTeams" ? quantity : details?.extraTeams ?? 0,
        }
        void updateExtras(next).catch((updateError) => {
          toast.error(updateError instanceof Error ? updateError.message : "Não foi possível atualizar os adicionais.")
        })
      }}
    />
  ) : null

  // A marca é a de quem cobra: o provider do pagamento emitido ou o que monta o cartão. Nunca fixa.
  const provider = (payment?.provider ?? details?.cardCheckout?.provider ?? null) as CheckoutPaymentProvider | null

  return (
    <PublicCheckoutFlow
      provider={provider}
      canRegeneratePix
      // Toda adesão é cobrada pelo provider ativo: PIX sem endereço, como antes no fluxo do provider.
      pixOnly
      availableMethods={details?.availableBillingTypes}
      cardCheckout={details?.cardCheckout ?? null}
      attemptStorageKey={getAttemptStorageKey(token)}
      details={mappedDetails}
      payment={mappedPayment}
      isLoading={isLoading}
      isSubmitting={isSubmitting}
      error={error}
      maxInstallments={maxInstallments}
      planExtras={planExtras}
      prefill={prefill}
      onSubmit={async (input) => {
        if (!mappedDetails) return
        const payload: PublicAdhesionCheckoutInput = {
          fullName: input.fullName.trim(),
          email: input.email.trim(),
          phone: input.phone,
          cpfCnpj: input.cpfCnpj,
          postalCode: input.postalCode,
          address: input.address.trim(),
          addressNumber: input.addressNumber.trim(),
          neighborhood: input.neighborhood.trim(),
          complement: input.complement ?? null,
          city: input.city.trim(),
          state: input.state.trim(),
          billingType: input.billingType,
          installments: input.billingType === "CREDIT_CARD" ? input.installments : 1,
          // Cartão só como token do Abacate Pay: o número nunca passa pela página nem pelo servidor.
          ...(input.cardToken ? { cardToken: input.cardToken } : {}),
        }
        await submitCheckout(payload)
      }}
      onRefreshStatus={async (options) => refreshPaymentStatus(options)}
    />
  )
}
