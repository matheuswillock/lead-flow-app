import { NextRequest, NextResponse } from "next/server"
import { resolveTeamScopedAccess } from "@/app/api/v1/teams/[teamId]/whatsapp-studio/utils/resolveTeamScopedAccess"
import { whatsAppStudioConnectionUseCase } from "@/app/api/useCases/whatsappStudio/WhatsAppStudioConnectionUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ teamId: string }> },
) {
  try {
    const { teamId } = await params
    const scoped = await resolveTeamScopedAccess(request, teamId)
    if (scoped.errorResponse) return scoped.errorResponse

    const output = await whatsAppStudioConnectionUseCase.getConnection(scoped.access)
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[WhatsAppStudioConnection][GET]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao consultar conexão do WhatsApp Studio"], null),
      { status: 500 },
    )
  }
}
