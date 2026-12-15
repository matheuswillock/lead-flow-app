import type { IBillingGracePaymentService } from "./IBillingGracePaymentService";
import type {
  BillingGraceCardInput,
  BillingGracePaymentQuote,
  BillingGracePaymentRecord,
  BillingGraceTeamSelection,
} from "../context/BillingGracePaymentTypes"
import { API_CLIENT_BASE } from "@/lib/route-map"
import type { BillingPayer } from "@/lib/billing/billing-payer"

const ENDPOINT = `${API_CLIENT_BASE}/billing-grace-payment`

export class BillingGracePaymentService implements IBillingGracePaymentService {
  async request<T>(supabaseId: string, init: RequestInit, options: { paymentId?: string; path?: string } = {}): Promise<T> {
    const query = options.paymentId ? `?paymentId=${encodeURIComponent(options.paymentId)}` : ""
    const response = await fetch(`${ENDPOINT}${options.path ?? ""}${query}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        "x-supabase-user-id": supabaseId,
      },
      cache: "no-store",
    });

    const result = await response.json();
    if (!result.isValid) {
      throw new Error(result.errorMessages?.join(", ") ?? "Request failed");
    }

    const value = result.result as T & { paymentInstructions?: { method?: string } | null; method?: string }
    if (value && typeof value === "object" && "paymentInstructions" in value && value.paymentInstructions?.method === "CARD") {
      value.method = "CREDIT_CARD"
    }
    return value;
  }

  getQuote(supabaseId: string): Promise<BillingGracePaymentQuote> {
    return this.request<BillingGracePaymentQuote>(supabaseId, { method: "GET" })
  }

  createPayment(
    supabaseId: string,
    idempotencyKey: string,
    payer: BillingPayer,
    cycle: string,
    keptUserIds: string[],
    teamSelection?: BillingGraceTeamSelection
  ): Promise<BillingGracePaymentRecord> {
    return this.request<BillingGracePaymentRecord>(supabaseId, {
      method: "POST",
      // Pagar implica o aceite dos termos (aviso ao lado do botão de pagar).
      body: JSON.stringify({
        idempotencyKey,
        payer,
        cycle,
        keptUserIds,
        ...(teamSelection
          ? {
              keptTeamIds: teamSelection.keptTeamIds,
              addedTeamNames: teamSelection.addedTeamNames,
              ...(teamSelection.addedUsers ? { addedUsers: teamSelection.addedUsers } : {}),
            }
          : {}),
        termsAccepted: true,
      }),
    })
  }

  /** Cobra o token do cartão (uso único, 60s). Rota própria: nunca cai na cobrança PIX. */
  createCardPayment(
    supabaseId: string,
    idempotencyKey: string,
    payer: BillingPayer,
    input: BillingGraceCardInput
  ): Promise<BillingGracePaymentRecord> {
    return this.request<BillingGracePaymentRecord>(
      supabaseId,
      {
        method: "POST",
        body: JSON.stringify({
          idempotencyKey,
          payer,
          cycle: input.cycle,
          keptUserIds: input.keptUserIds,
          ...(input.keptTeamIds ? { keptTeamIds: input.keptTeamIds } : {}),
          ...(input.addedTeamNames ? { addedTeamNames: input.addedTeamNames } : {}),
          ...(input.addedUsers ? { addedUsers: input.addedUsers } : {}),
          cardToken: input.cardToken,
          installments: input.installments,
          termsAccepted: true,
        }),
      },
      { path: "/card" }
    )
  }

  getPayment(supabaseId: string, paymentId: string): Promise<BillingGracePaymentRecord> {
    return this.request<BillingGracePaymentRecord>(supabaseId, { method: "GET" }, { paymentId })
  }
}
