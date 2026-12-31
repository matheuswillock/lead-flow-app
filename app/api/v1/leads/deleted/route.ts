import { NextRequest, NextResponse, connection } from "next/server";
import { Output } from "@/lib/output";
import { getTeamAccess, isManagerOrMaster } from "@/app/api/v1/utils/teamAccess";
import { listDeletedLeadsUseCase } from "@/app/api/useCases/deletedLeads/deletedLeadsInstances";
import {
  forbiddenDeletedLeads,
  jsonOutput,
  parseDeletedLeadListParams,
} from "@/app/api/v1/utils/deletedLeadRoutes";
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted";

/** Lixeira de leads do time. Só master e gerente; o time vem da checagem do servidor (teamAccess). */
export async function GET(request: NextRequest) {
  await connection();

  try {
    const teamAccess = await getTeamAccess(request);
    if (teamAccess.error) {
      return NextResponse.json(teamAccess.error, { status: teamAccess.status });
    }
    if (!isManagerOrMaster(teamAccess.access)) return forbiddenDeletedLeads();

    const parsed = parseDeletedLeadListParams(new URL(request.url).searchParams);
    if ("response" in parsed) return parsed.response;

    const output = await listDeletedLeadsUseCase.execute({
      scope: { kind: "team", teamId: teamAccess.access.teamId },
      params: parsed.params,
    });
    return jsonOutput(output, 200);
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[DeletedLeadsRoute][GET]", error);
    return jsonOutput(new Output(false, [], ["Erro interno do servidor"], null), 500);
  }
}
