import { NextResponse, type NextRequest } from "next/server"
import { listConversationsUseCase } from "@/app/api/useCases/whatsappStudio/ListConversationsUseCase"
import { resolveTeamScopedAccess } from "../../../utils/resolveTeamScopedAccess"

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ teamId: string; conversationId: string }> },
) {
  const { teamId, conversationId } = await context.params
  const resolved = await resolveTeamScopedAccess(request, teamId)
  if (resolved.errorResponse) return resolved.errorResponse

  const result = await listConversationsUseCase.markAsRead({
    access: resolved.access,
    conversationId,
  })

  return NextResponse.json(result.output, { status: result.status })
}
