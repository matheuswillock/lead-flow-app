import { NextResponse, type NextRequest } from "next/server"
import { getWhatsAppContactProfileUseCase } from "@/app/api/useCases/whatsappStudio/GetWhatsAppContactProfileUseCase"
import { resolveTeamScopedAccess } from "../../../utils/resolveTeamScopedAccess"

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ teamId: string; conversationId: string }> },
) {
  const { teamId, conversationId } = await context.params
  const resolved = await resolveTeamScopedAccess(request, teamId)
  if (resolved.errorResponse) return resolved.errorResponse

  const result = await getWhatsAppContactProfileUseCase.execute({
    access: resolved.access,
    conversationId,
  })
  return NextResponse.json(result.output, { status: result.status })
}
