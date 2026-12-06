import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { getTeamAccess } from "@/app/api/v1/utils/teamAccess"
import { mcpOAuthUseCase } from "@/app/api/useCases/mcpOAuth/McpOAuthUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

const deleteSchema = z.object({
  grantId: z.string().uuid("grantId deve ser um UUID válido."),
})

export async function GET(request: NextRequest) {
  try {
    const teamAccess = await getTeamAccess(request)
    if (teamAccess.error) {
      return NextResponse.json(teamAccess.error, { status: teamAccess.status })
    }

    const output = await mcpOAuthUseCase.listTeamGrants(teamAccess.access.teamId)
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[IntegrationsMcpRoute][GET]", error)
    return NextResponse.json(new Output(false, [], ["Erro interno do servidor"], null), {
      status: 500,
    })
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const teamAccess = await getTeamAccess(request)
    if (teamAccess.error) {
      return NextResponse.json(teamAccess.error, { status: teamAccess.status })
    }

    const body = await request.json().catch(() => null)
    const parsed = deleteSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        new Output(
          false,
          [],
          parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`),
          null
        ),
        { status: 400 }
      )
    }

    const output = await mcpOAuthUseCase.revokeTeamGrant(
      parsed.data.grantId,
      teamAccess.access.teamId
    )
    return NextResponse.json(output, { status: output.isValid ? 200 : 404 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[IntegrationsMcpRoute][DELETE]", error)
    return NextResponse.json(new Output(false, [], ["Erro interno do servidor"], null), {
      status: 500,
    })
  }
}
