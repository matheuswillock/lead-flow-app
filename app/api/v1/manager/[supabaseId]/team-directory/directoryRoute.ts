import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { Output } from "@/lib/output"
import { invalidatePublicFormBootstrapCache, invalidateTeamMembersCache } from "@/lib/cache/invalidation"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { getTeamAccess } from "@/app/api/v1/utils/teamAccess"
import type { DirectoryActor, DirectoryResult } from "@/app/api/useCases/teamDirectory/directoryResult"
import { TEAM_FUNCTIONS, TEAM_LEVELS, TEAM_PERMISSIONS } from "@/lib/teams/team-access"

export const teamAccessSchema = z.object({
  teamId: z.uuid("Escolha o time"),
  role: z.enum(TEAM_LEVELS, { message: "Escolha o nível de acesso" }),
  functions: z.array(z.enum(TEAM_FUNCTIONS)).max(TEAM_FUNCTIONS.length),
  permissions: z.array(z.enum(TEAM_PERMISSIONS)).max(TEAM_PERMISSIONS.length),
})

function errorResponse(status: number, messages: string[]): NextResponse {
  return NextResponse.json(new Output(false, [], messages, null), { status })
}

async function resolveActor(
  request: NextRequest,
  supabaseId: string
): Promise<{ actor: DirectoryActor } | { response: NextResponse }> {
  const requesterId = request.headers.get("x-supabase-user-id")
  if (!requesterId) return { response: errorResponse(401, ["Header x-supabase-user-id é obrigatório"]) }
  if (requesterId !== supabaseId) {
    return { response: errorResponse(403, ["Você só pode gerenciar seus próprios recursos"]) }
  }
  const teamAccess = await getTeamAccess(request)
  if ("error" in teamAccess) return { response: NextResponse.json(teamAccess.error, { status: teamAccess.status }) }
  return { actor: teamAccess.access }
}

/** Autentica, executa e responde. As rotas de "Usuários e times" só escolhem o caso de uso. */
export async function runDirectoryRoute(
  input: { request: NextRequest; supabaseId: string; name: string },
  execute: (actor: DirectoryActor) => Promise<DirectoryResult<unknown>>
): Promise<NextResponse> {
  try {
    const resolved = await resolveActor(input.request, input.supabaseId)
    if ("response" in resolved) return resolved.response
    const { output, status, changedTeamIds } = await execute(resolved.actor)
    for (const teamId of changedTeamIds) {
      invalidateTeamMembersCache({ teamId })
      invalidatePublicFormBootstrapCache({ teamId })
    }
    return NextResponse.json(output, { status })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    if (error instanceof z.ZodError) return errorResponse(400, error.issues.map((issue) => issue.message))
    console.error(`[TeamDirectoryRoute][${input.name}]`, {
      message: error instanceof Error ? error.message : "unknown",
    })
    return errorResponse(500, ["Não foi possível concluir. Tente de novo em instantes."])
  }
}

/** Corpo ausente ou malformado vira erro de validação, não erro interno. */
export async function readBody<T>(request: NextRequest, schema: z.ZodType<T>): Promise<T> {
  const body: unknown = await request.json().catch(() => null)
  return schema.parse(body)
}
