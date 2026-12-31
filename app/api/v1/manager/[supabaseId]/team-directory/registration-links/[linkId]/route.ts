import { NextRequest } from "next/server"
import { z } from "zod"
import { manageTeamRegistrationUseCase } from "@/app/api/useCases/teamDirectory/teamDirectoryComposition"
import { runDirectoryRoute } from "../../directoryRoute"

const linkIdSchema = z.uuid("Link inválido")

/**
 * DELETE /api/v1/manager/[supabaseId]/team-directory/registration-links/[linkId]
 * Cancela o link. Os pedidos já recebidos continuam na lista.
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ supabaseId: string; linkId: string }> }
) {
  const { supabaseId, linkId } = await params
  return runDirectoryRoute({ request, supabaseId, name: "DELETE registration-link" }, (actor) =>
    manageTeamRegistrationUseCase.cancelLink(actor, linkIdSchema.parse(linkId))
  )
}
