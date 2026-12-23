import { NextRequest, NextResponse } from 'next/server';
import { Output } from '@/lib/output';
import { getTeamAccess, hasLeadAccess } from '@/app/api/v1/utils/teamAccess';
import { rethrowIfPrerenderInterrupted } from '@/lib/http/rethrow-if-prerender-interrupted';
import { finalizeLeadContractUseCase } from '@/app/api/useCases/leads/FinalizeLeadContractUseCase';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const teamAccess = await getTeamAccess(request);
    if (teamAccess.error) {
      return NextResponse.json(teamAccess.error, { status: teamAccess.status });
    }
    if (!hasLeadAccess(teamAccess.access.teamMember)) {
      const output = new Output(false, [], ['Acesso negado: função SDR necessária para visualizar leads.'], null);
      return NextResponse.json(output, { status: 403 });
    }

    const { id: leadId } = await params;
    const body = await request.json();

    const result = await finalizeLeadContractUseCase.execute({
      leadId,
      teamId: teamAccess.access.teamId,
      profileId: teamAccess.access.profileId,
      body,
    });
    return NextResponse.json(result.output, { status: result.status });
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error('[FinalizeLeadRoute][POST] Erro ao finalizar contrato:', error);
    return NextResponse.json(
      new Output(false, [], ['Erro interno ao finalizar contrato'], null),
      { status: 500 }
    );
  }
}
