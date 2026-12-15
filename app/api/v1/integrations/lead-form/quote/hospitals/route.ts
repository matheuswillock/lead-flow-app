import { NextRequest, NextResponse } from "next/server";
import { Output } from "@/lib/output";
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted";
import { PUBLIC_LEAD_QUOTE_MESSAGES } from "@/app/api/useCases/integrations/PublicLeadQuoteUseCase";
import { publicLeadQuoteUseCase } from "@/app/api/useCases/integrations/publicLeadQuoteUseCaseInstance";
import { LeadFormQuoteHospitalsQuerySchema } from "../DTO/requestLeadFormQuote";
import { guardPublicQuoteRequest } from "../rateLimit";

export async function GET(request: NextRequest) {
  try {
    const url = new URL(request.url);
    const validation = LeadFormQuoteHospitalsQuerySchema.safeParse({
      teamId: url.searchParams.get("teamId"),
      supabaseId: url.searchParams.get("supabaseId"),
      uf: url.searchParams.get("uf"),
      q: url.searchParams.get("q"),
    });
    if (!validation.success) {
      return NextResponse.json(new Output(false, [], validation.error.issues.map((issue) => issue.message), null), { status: 400 });
    }

    const blocked = await guardPublicQuoteRequest(request, validation.data.teamId, "quote-hospitals", 300);
    if (blocked) return blocked;

    const { teamId, uf, q } = validation.data;
    const output = await publicLeadQuoteUseCase.searchHospitals(teamId, uf, q);
    const status = output.isValid ? 200 : output.errorMessages.includes(PUBLIC_LEAD_QUOTE_MESSAGES.DISABLED) ? 404 : 500;
    return NextResponse.json(output, { status });
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[LeadFormQuoteHospitalsRoute][GET] Erro inesperado:", error);
    return NextResponse.json(new Output(false, [], ["Erro interno do servidor"], null), { status: 500 });
  }
}
