import { NextRequest, NextResponse } from "next/server";
import { Output } from "@/lib/output";
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted";
import { invalidateLeadCache } from "@/lib/cache/invalidation";
import { detectSqlInjection } from "@/app/api/v1/utils/inputSecurity";
import { PUBLIC_LEAD_QUOTE_MESSAGES } from "@/app/api/useCases/integrations/PublicLeadQuoteUseCase";
import { publicLeadQuoteUseCase } from "@/app/api/useCases/integrations/publicLeadQuoteUseCaseInstance";
import { LeadFormQuoteCreateSchema } from "./DTO/requestLeadFormQuote";
import { guardPublicQuoteRequest, PUBLIC_QUOTE_CREATE_PER_IP_LIMIT } from "./rateLimit";

const clean = (value?: string | null) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

/** Cria o lead com a cotação da aba Cotação e devolve só o token do link do cliente. */
export async function POST(request: NextRequest) {
  try {
    const validation = LeadFormQuoteCreateSchema.safeParse(await request.json().catch(() => null));
    if (!validation.success) {
      return NextResponse.json(new Output(false, [], validation.error.issues.map((issue) => issue.message), null), { status: 400 });
    }
    const data = validation.data;

    const blocked = await guardPublicQuoteRequest(request, data.teamId, "quote-create", PUBLIC_QUOTE_CREATE_PER_IP_LIMIT);
    if (blocked) return blocked;

    const suspicious = [data.contact.name, data.contact.email, data.contact.phone, data.contact.cnpj, data.answers.currentOperator]
      .filter((value): value is string => !!value)
      .some((value) => detectSqlInjection(value).suspicious);
    if (suspicious) {
      console.warn("[LeadFormQuoteRoute][POST] Conteúdo suspeito detectado", { teamId: data.teamId });
      return NextResponse.json(new Output(false, [], ["Dados inválidos para submissão."], null), { status: 400 });
    }

    const output = await publicLeadQuoteUseCase.createLeadWithQuote(data, {
      source: clean(data.utmSource) ?? "public_lead_form_quote",
      utmSource: clean(data.utmSource),
      utmMedium: clean(data.utmMedium),
      utmCampaign: clean(data.utmCampaign),
      landingUrl: clean(data.landingUrl),
      referrer: clean(data.referrer) ?? clean(request.headers.get("referer")),
      userAgent: clean(request.headers.get("user-agent")),
      ip: clean(request.headers.get("x-forwarded-for")?.split(",")[0]),
      submittedAt: new Date().toISOString(),
    });

    const { token, leadId } = (output.result ?? {}) as { token?: string; leadId?: string };
    if (leadId) invalidateLeadCache({ leadId, teamId: data.teamId });

    if (!output.isValid) {
      const status = output.errorMessages.includes(PUBLIC_LEAD_QUOTE_MESSAGES.DISABLED)
        ? 404
        : [PUBLIC_LEAD_QUOTE_MESSAGES.INTERNAL, PUBLIC_LEAD_QUOTE_MESSAGES.QUOTE_NOT_SAVED].some((message) =>
              output.errorMessages.includes(message),
            )
          ? 500
          : 400;
      return NextResponse.json(new Output(false, [], output.errorMessages, null), { status });
    }

    console.info("[LeadFormQuoteRoute][POST] Lead com cotação registrado", { teamId: data.teamId });
    // Nunca devolve o lead (id, e-mails da equipe ou se já existia): só o link do cliente.
    return NextResponse.json(new Output(true, output.successMessages, [], { token }), { status: 201 });
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[LeadFormQuoteRoute][POST] Erro inesperado:", error);
    return NextResponse.json(new Output(false, [], ["Erro interno do servidor"], null), { status: 500 });
  }
}
