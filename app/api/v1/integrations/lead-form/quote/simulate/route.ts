import { NextRequest, NextResponse } from "next/server";
import { Output } from "@/lib/output";
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted";
import { PUBLIC_LEAD_QUOTE_MESSAGES } from "@/app/api/useCases/integrations/PublicLeadQuoteUseCase";
import { publicLeadQuoteUseCase } from "@/app/api/useCases/integrations/publicLeadQuoteUseCaseInstance";
import { LeadFormQuoteSimulateSchema } from "../DTO/requestLeadFormQuote";
import { guardPublicQuoteRequest } from "../rateLimit";

export async function POST(request: NextRequest) {
  try {
    const validation = LeadFormQuoteSimulateSchema.safeParse(await request.json().catch(() => null));
    if (!validation.success) {
      return NextResponse.json(new Output(false, [], validation.error.issues.map((issue) => issue.message), null), { status: 400 });
    }

    const blocked = await guardPublicQuoteRequest(request, validation.data.teamId, "quote-simulate", 60);
    if (blocked) return blocked;

    const output = await publicLeadQuoteUseCase.simulate(validation.data.teamId, validation.data.answers);
    const status = output.isValid ? 200 : output.errorMessages.includes(PUBLIC_LEAD_QUOTE_MESSAGES.DISABLED) ? 404 : 500;
    return NextResponse.json(output, { status });
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[LeadFormQuoteSimulateRoute][POST] Erro inesperado:", error);
    return NextResponse.json(new Output(false, [], ["Erro interno do servidor"], null), { status: 500 });
  }
}
