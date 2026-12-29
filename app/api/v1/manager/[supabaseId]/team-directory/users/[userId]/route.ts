import { NextRequest } from "next/server"
import { z } from "zod"
import { manageDirectoryUserUseCase } from "@/app/api/useCases/teamDirectory/teamDirectoryComposition"
import { personDataSchema } from "@/lib/teams/team-registration"
import { readBody, runDirectoryRoute, teamAccessSchema } from "../../directoryRoute"

type RouteContext = { params: Promise<{ supabaseId: string; userId: string }> }

const userIdSchema = z.uuid("Usuário inválido")
const updateUserSchema = z.object({
  person: personDataSchema.optional(),
  memberships: z
    .array(teamAccessSchema)
    .max(100)
    .refine(
      (memberships) => new Set(memberships.map((membership) => membership.teamId)).size === memberships.length,
      "O mesmo time aparece duas vezes"
    ),
})

/**
 * PUT /api/v1/manager/[supabaseId]/team-directory/users/[userId]
 * Salva os dados e a lista completa de times que este gestor administra para a pessoa.
 */
export async function PUT(request: NextRequest, { params }: RouteContext) {
  const { supabaseId, userId } = await params
  return runDirectoryRoute({ request, supabaseId, name: "PUT user" }, async (actor) =>
    manageDirectoryUserUseCase.update({
      actor,
      userId: userIdSchema.parse(userId),
      ...(await readBody(request, updateUserSchema)),
    })
  )
}

/**
 * DELETE /api/v1/manager/[supabaseId]/team-directory/users/[userId]
 * Tira a pessoa de todos os times que este gestor administra.
 */
export async function DELETE(request: NextRequest, { params }: RouteContext) {
  const { supabaseId, userId } = await params
  return runDirectoryRoute({ request, supabaseId, name: "DELETE user" }, (actor) =>
    manageDirectoryUserUseCase.remove({ actor, userId: userIdSchema.parse(userId) })
  )
}
