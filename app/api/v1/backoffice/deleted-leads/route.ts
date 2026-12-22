import { NextRequest, connection } from "next/server";
import { Output } from "@/lib/output";
import { listDeletedLeadsUseCase } from "@/app/api/useCases/deletedLeads/deletedLeadsInstances";
import { backofficeLeadKinds } from "@/app/api/useCases/deletedLeads/deletedLeadQuery";
import {
  jsonOutput,
  parseDeletedLeadListParams,
  requireDeletedLeadsBackofficeAccess,
} from "@/app/api/v1/utils/deletedLeadRoutes";
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted";

/**
 * Lixeira do backoffice. `kind` escolhe o escopo: studio (leads dos times), backoffice (leads do
 * próprio backoffice) ou all (padrão). Leads de estúdio trazem o nome do time e se ele foi excluído.
 */
export async function GET(request: NextRequest) {
  await connection();

  try {
    const access = await requireDeletedLeadsBackofficeAccess(request);
    if ("response" in access) return access.response;

    const parsed = parseDeletedLeadListParams(new URL(request.url).searchParams);
    if ("response" in parsed) return parsed.response;

    const output = await listDeletedLeadsUseCase.execute({
      scope: { kind: "backoffice", leadKinds: backofficeLeadKinds(parsed.params.kind) },
      params: parsed.params,
    });
    return jsonOutput(output, 200);
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[BackofficeDeletedLeadsRoute][GET]", error);
    return jsonOutput(new Output(false, [], ["Erro interno"], null), 500);
  }
}
