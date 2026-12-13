import { NextRequest, NextResponse } from "next/server";
import { Output } from "@/lib/output";
import { consumePublicFormRateLimit, publicFormRequestFingerprint } from "@/lib/public-forms/rate-limit";
import { rejectRestrictedPublicFormTeam } from "@/app/api/v1/public-forms/publicFormAccess";

const RATE_LIMIT_MESSAGE = "Recebemos muitos envios agora. Tente de novo em alguns minutos.";

/**
 * Teto por IP+time e bloqueio de time restrito, comuns aos endpoints públicos da aba Cotação.
 * `bucket` separa a cota de cada endpoint; `limit` é por janela de 10 minutos.
 */
export async function guardPublicQuoteRequest(
  request: NextRequest,
  teamId: string,
  bucket: "quote-hospitals" | "quote-simulate" | "quote-create",
  limit: number,
): Promise<NextResponse | null> {
  const rate = await consumePublicFormRateLimit(`lead-form-${bucket}:${teamId}:${publicFormRequestFingerprint(request)}`, {
    limit,
    windowMs: 10 * 60_000,
  });
  if (!rate.allowed) {
    return NextResponse.json(new Output(false, [], [RATE_LIMIT_MESSAGE], null), {
      status: 429,
      headers: { "Retry-After": String(rate.retryAfterSeconds) },
    });
  }
  return rejectRestrictedPublicFormTeam(teamId);
}
