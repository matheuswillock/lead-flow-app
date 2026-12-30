import { NextRequest } from "next/server"
import { z } from "zod"
import { manageTeamRegistrationUseCase } from "@/app/api/useCases/teamDirectory/teamDirectoryComposition"
import { readBody, runDirectoryRoute, teamAccessSchema } from "../../../directoryRoute"

const requestIdSchema = z.uuid("Pedido inválido")
const approveSchema = z.object({ access: teamAccessSchema })

/**
 * POST /api/v1/manager/[supabaseId]/team-directory/registration-requests/[requestId]/approve
 * Aprova o cadastro recebido pelo link com o acesso escolhido pelo gestor.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ supabaseId: string; requestId: string }> }
) {
  const { supabaseId, requestId } = await params
  return runDirectoryRoute({ request, supabaseId, name: "POST approve" }, async (actor) =>
    manageTeamRegistrationUseCase.approve({
      actor,
      requestId: requestIdSchema.parse(requestId),
      ...(await readBody(request, approveSchema)),
    })
  )
}
