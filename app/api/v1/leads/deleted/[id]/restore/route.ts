import type { NextRequest } from "next/server";
import { Output } from "@/lib/output";
import { restoreDeletedLeadUseCase } from "@/app/api/useCases/deletedLeads/deletedLeadsInstances";
import { invalidateRestoredLeadCache } from "@/lib/cache/invalidation";
import {
  isLeadId,
  jsonOutput,
  notFoundDeletedLead,
  requireDeletedLeadsTeamAccess,
  restoreHttpStatus,
} from "@/app/api/v1/utils/deletedLeadRoutes";
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted";

/** Tira o lead da lixeira. Conflito e lead mesclado respondem 409 com o motivo. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const access = await requireDeletedLeadsTeamAccess(request);
    if ("response" in access) return access.response;

    const { id } = await params;
    if (!isLeadId(id)) return notFoundDeletedLead();

    const { teamId, profileId } = access.access;
    const output = await restoreDeletedLeadUseCase.execute({
      leadId: id,
      kind: "studio",
      teamId,
      actorProfileId: profileId,
      source: "app",
    });
    if (output.isValid) invalidateRestoredLeadCache({ leadId: id, teamId });
    return jsonOutput(output, restoreHttpStatus(output));
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[DeletedLeadRestoreRoute][POST]", error);
    return jsonOutput(new Output(false, [], ["Erro interno do servidor"], null), 500);
  }
}
