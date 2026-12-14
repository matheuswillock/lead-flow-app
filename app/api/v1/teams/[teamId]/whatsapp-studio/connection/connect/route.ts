import { NextRequest, NextResponse } from "next/server"
import { resolveTeamScopedAccess } from "@/app/api/v1/teams/[teamId]/whatsapp-studio/utils/resolveTeamScopedAccess"
import { whatsAppStudioConnectionUseCase } from "@/app/api/useCases/whatsappStudio/WhatsAppStudioConnectionUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ teamId: string }> },
) {
  try {
    const { teamId } = await params
    const scoped = await resolveTeamScopedAccess(request, teamId)
    if (scoped.errorResponse) return scoped.errorResponse

    const output = await whatsAppStudioConnectionUseCase.connect(scoped.access)
    if (!output.isValid) {
      const msg = output.errorMessages[0] ?? ""
      const status = msg.includes("Master") || msg.includes("add-on") ? 403 : 400
      return NextResponse.json(output, { status })
    }

    return NextResponse.json(output, { status: 200 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[WhatsAppStudioConnect][POST]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao conectar WhatsApp Studio"], null),
      { status: 500 },
    )
  }
}
