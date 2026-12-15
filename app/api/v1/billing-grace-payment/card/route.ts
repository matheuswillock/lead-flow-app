import { NextRequest, NextResponse } from "next/server"
import { getBillingGracePaymentUseCase } from "@/app/api/useCases/billingGracePayment/billingGracePaymentComposition"
import type { RenewalAddedUserInput } from "@/app/api/shared/billing/renewalQuote"
import { Output } from "@/lib/output"
import { hasTermsAcceptance, TERMS_ACCEPTANCE_REQUIRED_MESSAGE } from "@/lib/legal/terms-acceptance"
import { LEGAL_DOCUMENTS_VERSION } from "@/lib/legal/legal-document-types"
import { parseBillingPayer } from "@/lib/billing/billing-payer"

const useCase = getBillingGracePaymentUseCase()

export async function POST(request: NextRequest) {
  const supabaseId = request.headers.get("x-supabase-user-id")
  if (!supabaseId) return NextResponse.json({ error: "Não autorizado" }, { status: 401 })
  try {
    const body = (await request.json()) as {
      idempotencyKey?: string
      cycle?: string
      keptUserIds?: unknown
      keptTeamIds?: unknown
      addedTeamNames?: unknown
      addedUsers?: unknown
      cardToken?: string
      installments?: number
      termsAccepted?: unknown
      payer?: unknown
    }
    if (!hasTermsAcceptance(body.termsAccepted)) {
      return NextResponse.json(new Output(false, [], [TERMS_ACCEPTANCE_REQUIRED_MESSAGE], null), { status: 400 })
    }
    const addedUsers = Array.isArray(body.addedUsers)
      ? body.addedUsers.filter((item): item is RenewalAddedUserInput => (
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as RenewalAddedUserInput).name === "string" &&
          typeof (item as RenewalAddedUserInput).email === "string" &&
          ((item as RenewalAddedUserInput).role === "operator" || (item as RenewalAddedUserInput).role === "manager")
        ))
      : undefined
    const output = await useCase.createCardPayment({
      supabaseId,
      idempotencyKey: typeof body.idempotencyKey === "string" ? body.idempotencyKey : "",
      cycle: typeof body.cycle === "string" ? body.cycle : "",
      payer: parseBillingPayer(body.payer),
      keptUserIds: Array.isArray(body.keptUserIds) ? body.keptUserIds.filter((id): id is string => typeof id === "string") : undefined,
      keptTeamIds: Array.isArray(body.keptTeamIds) ? body.keptTeamIds.filter((id): id is string => typeof id === "string") : undefined,
      addedTeamNames: Array.isArray(body.addedTeamNames) ? body.addedTeamNames.filter((name): name is string => typeof name === "string") : undefined,
      addedUsers,
      cardToken: typeof body.cardToken === "string" ? body.cardToken : "",
      installments: typeof body.installments === "number" ? body.installments : 1,
      // Mesmo carimbo do add-on: momento do aceite e versão vigente dos documentos.
      termsAcceptedAt: new Date().toISOString(),
      termsVersion: LEGAL_DOCUMENTS_VERSION,
    })
    return NextResponse.json(output, { status: output.isValid ? 201 : 400 })
  } catch {
    return NextResponse.json({ error: "Payload inválido" }, { status: 400 })
  }
}
