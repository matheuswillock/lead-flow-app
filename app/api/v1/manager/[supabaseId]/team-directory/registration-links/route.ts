import { NextRequest } from "next/server"
import { z } from "zod"
import { manageTeamRegistrationUseCase } from "@/app/api/useCases/teamDirectory/teamDirectoryComposition"
import { readBody, runDirectoryRoute } from "../directoryRoute"

const createLinkSchema = z.object({ teamId: z.uuid("Escolha o time") })

/**
 * POST /api/v1/manager/[supabaseId]/team-directory/registration-links
 * Gera o link que a equipe usa para preencher os próprios dados.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ supabaseId: string }> }) {
  const { supabaseId } = await params
  return runDirectoryRoute({ request, supabaseId, name: "POST registration-links" }, async (actor) => {
    const { teamId } = await readBody(request, createLinkSchema)
    return manageTeamRegistrationUseCase.createLink(actor, teamId)
  })
}
