import { scheduleShareUseCase } from "@/app/api/useCases/scheduleShare/ScheduleShareComposition";
import { getTeamAccess, hasLeadAccess } from "@/app/api/v1/utils/teamAccess";
import { featureAccessUseCase } from "@/app/api/useCases/featureAccess/FeatureAccessUseCase";
import { FEATURE_SLUGS } from "@/lib/features/feature-slugs";
import { Output } from "@/lib/output";
import { NextRequest, NextResponse } from "next/server";
import { rethrowIfPrerenderInterrupted } from '@/lib/http/rethrow-if-prerender-interrupted';

async function authorizeScheduleShare(request: NextRequest) {
  const teamAccess = await getTeamAccess(request);
  if (teamAccess.error) {
    return { error: NextResponse.json(teamAccess.error, { status: teamAccess.status }) };
  }
  if (!hasLeadAccess(teamAccess.access.teamMember)) {
    return {
      error: NextResponse.json(
        new Output(false, [], ["Acesso negado: função SDR necessária para compartilhar agendamentos."], null),
        { status: 403 }
      ),
    };
  }

  const featureAccess = await featureAccessUseCase.execute({
    profileId: teamAccess.access.profileId,
    managerId: teamAccess.access.managerId,
    activeTeamId: teamAccess.access.teamId,
    teamContext: {
      isMaster: teamAccess.access.isMaster,
      role: teamAccess.access.teamMember.role,
      functions: teamAccess.access.teamMember.functions,
      canManageAccountTeams: teamAccess.access.canManageAccountTeams,
      canCreateAccountUsers: teamAccess.access.canCreateAccountUsers,
    },
  });
  const grantedSlugs = (featureAccess.result as { slugs?: string[] } | null)?.slugs ?? [];
  if (!featureAccess.isValid || !grantedSlugs.includes(FEATURE_SLUGS.ANTI_NO_SHOW)) {
    return {
      error: NextResponse.json(
        new Output(false, [], ["Recurso Anti no-show não está ativo para este time."], null),
        { status: 403 },
      ),
    };
  }

  return { access: teamAccess.access };
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authorizeScheduleShare(request);
    if (auth.error) return auth.error;

    const { id: leadId } = await params;
    if (!leadId) {
      return NextResponse.json(new Output(false, [], ["ID do lead é obrigatório."], null), { status: 400 });
    }

    const output = await scheduleShareUseCase.getExistingPublicShare({
      leadId,
      teamId: auth.access.teamId,
    });

    return NextResponse.json(output, { status: output.isValid ? 200 : 400 });
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[LeadScheduleShareRoute][GET]", error);
    return NextResponse.json(new Output(false, [], ["Erro interno do servidor."], null), { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await authorizeScheduleShare(request);
    if (auth.error) return auth.error;

    const { id: leadId } = await params;
    if (!leadId) {
      return NextResponse.json(new Output(false, [], ["ID do lead é obrigatório."], null), { status: 400 });
    }

    const output = await scheduleShareUseCase.createPublicShare({
      leadId,
      teamId: auth.access.teamId,
      actorProfileId: auth.access.profileId,
    });

    return NextResponse.json(output, { status: output.isValid ? 200 : 400 });
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[LeadScheduleShareRoute][POST]", error);
    return NextResponse.json(new Output(false, [], ["Erro interno do servidor."], null), { status: 500 });
  }
}
