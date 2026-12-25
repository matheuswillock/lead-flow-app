import { NextResponse, type NextRequest } from "next/server"
import { transcribeAudioMessageUseCase } from "@/app/api/useCases/whatsappStudio/TranscribeAudioMessageUseCase"
import { resolveTeamScopedAccess } from "../../../../../utils/resolveTeamScopedAccess"

type RouteContext = {
  params: Promise<{ teamId: string; conversationId: string; messageId: string }>
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { teamId, conversationId, messageId } = await context.params
  const resolved = await resolveTeamScopedAccess(request, teamId)
  if (resolved.errorResponse) return resolved.errorResponse

  const result = await transcribeAudioMessageUseCase.enqueueOnDemand({
    access: resolved.access,
    conversationId,
    messageId,
  })
  return NextResponse.json(result.output, { status: result.status })
}
