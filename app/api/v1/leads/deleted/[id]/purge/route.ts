import { after, type NextRequest } from "next/server";
import { Output } from "@/lib/output";
import { purgeDeletedLeadUseCase } from "@/app/api/useCases/deletedLeads/deletedLeadsInstances";
import { invalidateLeadFullCache } from "@/lib/cache/invalidation";
import { handleLeadDeletionOutcome } from "@/app/api/services/leads/leadDeletionAlerts";
import {
  isLeadId,
  jsonOutput,
  notFoundDeletedLead,
  parseJsonBody,
  purgeBodySchema,
  purgeHttpStatus,
  requireDeletedLeadsTeamAccess,
} from "@/app/api/v1/utils/deletedLeadRoutes";
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted";

/**
 * Purga definitiva de um lead da lixeira. Body `{ confirmLeadCode }`, um lead por vez. Pausa da
 * trava responde 429 com Retry-After (mesmo contrato do DELETE). A limpeza de arquivos e o alerta
 * rodam depois da resposta.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const access = await requireDeletedLeadsTeamAccess(request);
    if ("response" in access) return access.response;

    const { id } = await params;
    if (!isLeadId(id)) return notFoundDeletedLead();

    const body = await parseJsonBody(request, purgeBodySchema);
    if ("response" in body) return body.response;

    const { teamId, profileId } = access.access;
    const output = await purgeDeletedLeadUseCase.execute(
      { leadId: id, teamId, actorProfileId: profileId, confirmLeadCode: body.data.confirmLeadCode },
      { afterResponse: after },
    );
    handleLeadDeletionOutcome({ teamId, result: output.result });
    if (output.isValid) invalidateLeadFullCache({ leadId: id, teamId });

    const retryAfter = output.result?.retryAfterSeconds;
    const headers = output.result?.status === "paused" ? { "Retry-After": String(retryAfter) } : undefined;
    return jsonOutput(output, purgeHttpStatus(output), headers);
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[DeletedLeadPurgeRoute][POST]", error);
    return jsonOutput(new Output(false, [], ["Erro interno do servidor"], null), 500);
  }
}
