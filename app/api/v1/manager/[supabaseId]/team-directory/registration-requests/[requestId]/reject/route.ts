import { NextRequest } from "next/server"
import { z } from "zod"
import { manageTeamRegistrationUseCase } from "@/app/api/useCases/teamDirectory/teamDirectoryComposition"
import { runDirectoryRoute } from "../../../directoryRoute"

const requestIdSchema = z.uuid("Pedido inválido")

/**
 * POST /api/v1/manager/[supabaseId]/team-directory/registration-requests/[requestId]/reject
 * Tira o pedido da lista. A pessoa não é avisada.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ supabaseId: string; requestId: string }> }
) {
  const { supabaseId, requestId } = await params
  return runDirectoryRoute({ request, supabaseId, name: "POST reject" }, (actor) =>
    manageTeamRegistrationUseCase.reject(actor, requestIdSchema.parse(requestId))
  )
}
