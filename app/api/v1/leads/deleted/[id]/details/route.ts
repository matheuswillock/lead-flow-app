import type { NextRequest } from "next/server";
import { Output } from "@/lib/output";
import { getDeletedLeadCardUseCase } from "@/app/api/useCases/deletedLeads/deletedLeadsInstances";
import {
  isLeadId,
  jsonOutput,
  notFoundDeletedLead,
  requireDeletedLeadsTeamAccess,
} from "@/app/api/v1/utils/deletedLeadRoutes";
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted";

/** Card completo, só leitura, de um lead excluído do time. Lead de outro time responde 404. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const access = await requireDeletedLeadsTeamAccess(request);
    if ("response" in access) return access.response;

    const { id } = await params;
    if (!isLeadId(id)) return notFoundDeletedLead();

    const output = await getDeletedLeadCardUseCase.execute({ leadId: id, teamId: access.access.teamId });
    return output.isValid ? jsonOutput(output, 200) : notFoundDeletedLead();
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[DeletedLeadDetailsRoute][GET]", error);
    return jsonOutput(new Output(false, [], ["Erro interno do servidor"], null), 500);
  }
}
