import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { getTeamAccess } from "@/app/api/v1/utils/teamAccess"
import { mcpOAuthUseCase } from "@/app/api/useCases/mcpOAuth/McpOAuthUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import {
  canManageTeamMcpConnections,
  type TeamMcpConnectionsAccessInput,
} from "@/lib/mcp/auth/teamMcpConnectionsAccess"

function toMcpConnectionsAccess(access: {
  isMaster: boolean
  teamMember: { role: string }
}): TeamMcpConnectionsAccessInput {
  return { isMaster: access.isMaster, teamMemberRole: access.teamMember.role }
}

const forbiddenOutput = new Output(
  false,
  [],
  ["Apenas o dono da conta e managers podem ver e revogar conexões MCP do time."],
  null
)

const deleteSchema = z.object({
  grantId: z.string().uuid("grantId deve ser um UUID válido."),
})

export async function GET(request: NextRequest) {
  try {
    const teamAccess = await getTeamAccess(request)
    if (teamAccess.error) {
      return NextResponse.json(teamAccess.error, { status: teamAccess.status })
    }

    if (!canManageTeamMcpConnections(toMcpConnectionsAccess(teamAccess.access))) {
      return NextResponse.json(forbiddenOutput, { status: 403 })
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

    if (!canManageTeamMcpConnections(toMcpConnectionsAccess(teamAccess.access))) {
      return NextResponse.json(forbiddenOutput, { status: 403 })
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
