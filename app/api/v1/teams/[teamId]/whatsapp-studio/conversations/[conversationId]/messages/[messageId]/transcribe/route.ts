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

  let regenerate = false
  try {
    const body = (await request.json()) as { regenerate?: unknown } | null
    regenerate = body?.regenerate === true
  } catch {
    regenerate = false
  }

  const result = await transcribeAudioMessageUseCase.enqueueOnDemand({
    access: resolved.access,
    conversationId,
    messageId,
    regenerate,
  })
  return NextResponse.json(result.output, { status: result.status })
}
