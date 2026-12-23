import type { NextRequest } from "next/server";
import { Output } from "@/lib/output";
import { restoreDeletedLeadsBatchUseCase } from "@/app/api/useCases/deletedLeads/deletedLeadsInstances";
import { invalidateRestoredLeadCache } from "@/lib/cache/invalidation";
import {
  backofficeRestoreBatchBodySchema,
  jsonOutput,
  parseJsonBody,
  requireDeletedLeadsBackofficeAccess,
} from "@/app/api/v1/utils/deletedLeadRoutes";
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted";

/**
 * Restauração em lote (até 100 leads). Body `{ items: [{ leadId, kind, teamId? }] }`. Responde 200
 * com o resultado de cada lead: uma falha não aborta os demais.
 */
export async function POST(request: NextRequest) {
  try {
    const access = await requireDeletedLeadsBackofficeAccess(request);
    if ("response" in access) return access.response;

    const body = await parseJsonBody(request, backofficeRestoreBatchBodySchema);
    if ("response" in body) return body.response;

    const items = body.data.items.map((item) => ({
      leadId: item.leadId,
      kind: item.kind,
      teamId: item.teamId ?? null,
    }));
    const output = await restoreDeletedLeadsBatchUseCase.execute({
      items,
      actorProfileId: access.profileId,
    });

    for (const result of output.result.results as Array<{ leadId: string; kind: string; restored: boolean }>) {
      const item = items.find((candidate) => candidate.leadId === result.leadId);
      if (result.restored && result.kind === "studio" && item?.teamId) {
        invalidateRestoredLeadCache({ leadId: result.leadId, teamId: item.teamId });
      }
    }
    return jsonOutput(output, 200);
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[BackofficeDeletedLeadsBatchRoute][POST]", error);
    return jsonOutput(new Output(false, [], ["Erro interno"], null), 500);
  }
}
