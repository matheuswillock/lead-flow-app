import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { resolveTeamScopedAccess } from "@/app/api/v1/teams/[teamId]/whatsapp-studio/utils/resolveTeamScopedAccess"
import { whatsAppStudioConnectionUseCase } from "@/app/api/useCases/whatsappStudio/WhatsAppStudioConnectionUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

const bodySchema = z.object({
  isEnabled: z.boolean(),
})

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ teamId: string }> },
) {
  try {
    const { teamId } = await params
    const scoped = await resolveTeamScopedAccess(request, teamId)
    if (scoped.errorResponse) return scoped.errorResponse

    const rawBody = await request.json().catch(() => null)
    const parsed = bodySchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        new Output(false, [], ["Informe isEnabled (boolean)"], null),
        { status: 400 },
      )
    }

    const output = await whatsAppStudioConnectionUseCase.toggleEnabled(
      scoped.access,
      parsed.data.isEnabled,
    )
    if (!output.isValid) {
      const status = output.errorMessages[0]?.includes("Master") ? 403 : 400
      return NextResponse.json(output, { status })
    }

    return NextResponse.json(output, { status: 200 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[WhatsAppStudioToggle][PATCH]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao atualizar status do WhatsApp Studio"], null),
      { status: 500 },
    )
  }
}
