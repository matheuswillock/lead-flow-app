import { NextRequest } from "next/server"
import { z } from "zod"
import { updateDirectoryTeamUseCase } from "@/app/api/useCases/teamDirectory/teamDirectoryComposition"
import { TEAM_LEVELS } from "@/lib/teams/team-access"
import { TEAM_COLOR_KEYS, TEAM_ICON_KEYS } from "@/lib/teams/team-appearance"
import { readBody, runDirectoryRoute } from "../../directoryRoute"

const teamIdSchema = z.uuid("Time inválido")
const updateTeamSchema = z.object({
  name: z.string().trim().min(2, "Nome do time deve ter pelo menos 2 caracteres").max(80, "Nome do time muito longo"),
  color: z.enum(TEAM_COLOR_KEYS),
  icon: z.enum(TEAM_ICON_KEYS),
  members: z
    .array(z.object({ profileId: z.uuid(), role: z.enum(TEAM_LEVELS) }))
    .max(1000)
    .optional(),
})

/**
 * PUT /api/v1/manager/[supabaseId]/team-directory/teams/[teamId]
 * Salva nome, cor, ícone e, para quem cadastra usuários, os membros do time.
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ supabaseId: string; teamId: string }> }
) {
  const { supabaseId, teamId } = await params
  return runDirectoryRoute({ request, supabaseId, name: "PUT team" }, async (actor) =>
    updateDirectoryTeamUseCase.execute({
      actor,
      teamId: teamIdSchema.parse(teamId),
      ...(await readBody(request, updateTeamSchema)),
    })
  )
}
