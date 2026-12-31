import { NextRequest, NextResponse } from "next/server";
import { Output } from "@/lib/output";
import { consumePublicFormRateLimit, publicFormRequestFingerprint } from "@/lib/public-forms/rate-limit";
import { rejectRestrictedPublicFormTeam } from "@/app/api/v1/public-forms/publicFormAccess";

const RATE_LIMIT_MESSAGE = "Recebemos muitos envios agora. Tente de novo em alguns minutos.";
const TEN_MINUTES = 10 * 60_000;
const ONE_HOUR = 60 * 60_000;

/** O time inteiro costuma sair pelo mesmo IP (escritório, discador): o teto por IP precisa caber vários SDRs. */
export const PUBLIC_QUOTE_CREATE_PER_IP_LIMIT = 60;

export type PublicQuoteBucket = "quote-hospitals" | "quote-simulate" | "quote-create";

/**
 * Limites de cada endpoint público da aba Cotação. Todos têm teto por IP+time.
 * A criação de lead também divide o teto por time (200/h) com o formulário de
 * lead (`lead-form/route.ts`), para IPs variados não contornarem a cota.
 */
export function publicQuoteRateLimits(teamId: string, fingerprint: string, bucket: PublicQuoteBucket, perIpLimit: number) {
  const limits = [{ key: `lead-form-${bucket}:${teamId}:${fingerprint}`, options: { limit: perIpLimit, windowMs: TEN_MINUTES } }];
  if (bucket === "quote-create") {
    limits.push({ key: `lead-form-team:${teamId}`, options: { limit: 200, windowMs: ONE_HOUR } });
  }
  return limits;
}

/** Aplica os limites e bloqueia time restrito, nesta ordem. Devolve a resposta de recusa ou null. */
export async function guardPublicQuoteRequest(
  request: NextRequest,
  teamId: string,
  bucket: PublicQuoteBucket,
  perIpLimit: number,
): Promise<NextResponse | null> {
  for (const { key, options } of publicQuoteRateLimits(teamId, publicFormRequestFingerprint(request), bucket, perIpLimit)) {
    const rate = await consumePublicFormRateLimit(key, options);
    if (!rate.allowed) {
      return NextResponse.json(new Output(false, [], [RATE_LIMIT_MESSAGE], null), {
        status: 429,
        headers: { "Retry-After": String(rate.retryAfterSeconds) },
      });
    }
  }
  return rejectRestrictedPublicFormTeam(teamId);
}
