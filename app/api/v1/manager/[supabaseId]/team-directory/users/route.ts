import { NextRequest } from "next/server"
import { z } from "zod"
import { manageDirectoryUserUseCase } from "@/app/api/useCases/teamDirectory/teamDirectoryComposition"
import { personDataSchema } from "@/lib/teams/team-registration"
import { readBody, runDirectoryRoute, teamAccessSchema } from "../directoryRoute"

const createUserSchema = z.object({ person: personDataSchema, access: teamAccessSchema })

/**
 * POST /api/v1/manager/[supabaseId]/team-directory/users
 * Cria um usuário em um time. Sem vaga no plano, cria a cobrança e libera depois do pagamento.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ supabaseId: string }> }) {
  const { supabaseId } = await params
  return runDirectoryRoute({ request, supabaseId, name: "POST users" }, async (actor) =>
    manageDirectoryUserUseCase.create({ actor, ...(await readBody(request, createUserSchema)) })
  )
}
