import { NextRequest, NextResponse } from "next/server";
import { Output } from "@/lib/output";
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted";
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess";
import { requireManagerAccess } from "@/app/api/v1/backoffice/utils/requireManagerAccess";
import { backofficeDeletedTeamUseCase } from "@/app/api/useCases/backoffice/backofficeDeletedTeamComposition";

const FAILURE_STATUS: Record<string, number> = {
  not_deleted: 404,
  master_deleted: 409,
};

/** POST /api/v1/backoffice/deleted-teams/[teamId]/restore — restaura um time da lixeira. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ teamId: string }> }) {
  try {
    const access = await getBackofficeAccess(request);
    if (access.error) {
      return NextResponse.json(access.error, { status: access.status });
    }
    const denied = requireManagerAccess(access.access);
    if (denied) return denied;

    const { teamId } = await params;
    const output = await backofficeDeletedTeamUseCase.restoreTeam({
      teamId,
      actorProfileId: access.access.profileId,
    });
    if (output.isValid) {
      return NextResponse.json(output, { status: 200 });
    }
    const code = (output.result as { code?: string } | null)?.code ?? "";
    return NextResponse.json(output, { status: FAILURE_STATUS[code] ?? 400 });
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[BackofficeDeletedTeamRoute][POST]", error);
    return NextResponse.json(new Output(false, [], ["Erro interno"], null), { status: 500 });
  }
}
