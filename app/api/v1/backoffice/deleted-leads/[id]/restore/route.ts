import type { NextRequest } from "next/server";
import { Output } from "@/lib/output";
import { restoreDeletedLeadUseCase } from "@/app/api/useCases/deletedLeads/deletedLeadsInstances";
import { invalidateRestoredLeadCache } from "@/lib/cache/invalidation";
import {
  backofficeRestoreBodySchema,
  isLeadId,
  jsonOutput,
  notFoundDeletedLead,
  parseJsonBody,
  requireDeletedLeadsBackofficeAccess,
  restoreHttpStatus,
} from "@/app/api/v1/utils/deletedLeadRoutes";
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted";

/** Restaura um lead da lixeira. Body `{ kind, teamId? }`: teamId é obrigatório para lead de estúdio. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const access = await requireDeletedLeadsBackofficeAccess(request);
    if ("response" in access) return access.response;

    const { id } = await params;
    if (!isLeadId(id)) return notFoundDeletedLead();

    const body = await parseJsonBody(request, backofficeRestoreBodySchema);
    if ("response" in body) return body.response;

    const { kind, teamId } = body.data;
    const output = await restoreDeletedLeadUseCase.execute({
      leadId: id,
      kind,
      teamId: teamId ?? null,
      actorProfileId: access.profileId,
      source: "backoffice",
    });
    if (output.isValid && kind === "studio" && teamId) invalidateRestoredLeadCache({ leadId: id, teamId });
    return jsonOutput(output, restoreHttpStatus(output));
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[BackofficeDeletedLeadRestoreRoute][POST]", error);
    return jsonOutput(new Output(false, [], ["Erro interno"], null), 500);
  }
}
