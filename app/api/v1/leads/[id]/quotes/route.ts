import { NextRequest, NextResponse, connection } from "next/server";
import { getTeamAccess, hasLeadActivityAccess } from "@/app/api/v1/utils/teamAccess";
import { Output } from "@/lib/output";
import { PlanQuoteUseCase, PLAN_QUOTE_MESSAGES } from "@/app/api/useCases/planSimulator/PlanQuoteUseCase";
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  await connection();

  try {
    const teamAccess = await getTeamAccess(request);
    if (teamAccess.error) {
      return NextResponse.json(teamAccess.error, { status: teamAccess.status });
    }

    if (!hasLeadActivityAccess(teamAccess.access.teamMember)) {
      const output = new Output(
        false,
        [],
        ["Acesso negado: função SDR ou CLOSER necessária para visualizar cotações do lead."],
        null
      );
      return NextResponse.json(output, { status: 403 });
    }

    const { id: leadId } = await params;
    if (!leadId) {
      const output = new Output(false, [], ["ID do lead é obrigatório."], null);
      return NextResponse.json(output, { status: 400 });
    }

    const output = await new PlanQuoteUseCase().listByLead(teamAccess.access.teamId, leadId);
    const status = output.isValid
      ? 200
      : output.errorMessages.includes(PLAN_QUOTE_MESSAGES.LEAD_NOT_FOUND)
        ? 404
        : 400;
    return NextResponse.json(output, { status });
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[LeadQuotesRoute][GET] Erro ao listar cotações do lead:", error);
    const output = new Output(false, [], ["Erro interno do servidor."], null);
    return NextResponse.json(output, { status: 500 });
  }
}
