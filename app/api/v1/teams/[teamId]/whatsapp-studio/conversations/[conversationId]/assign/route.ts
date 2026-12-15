import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { Output } from "@/lib/output"
import { assignConversationUseCase } from "@/app/api/useCases/whatsappStudio/AssignConversationUseCase"
import { resolveTeamScopedAccess } from "../../../utils/resolveTeamScopedAccess"

const assignSchema = z.object({
  sdrProfileId: z.string().uuid().nullable().optional(),
  closerProfileId: z.string().uuid().nullable().optional(),
  responsibleProfileId: z.string().uuid().nullable().optional(),
})

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ teamId: string; conversationId: string }> },
) {
  const { teamId, conversationId } = await context.params
  const resolved = await resolveTeamScopedAccess(request, teamId)
  if (resolved.errorResponse) return resolved.errorResponse

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(new Output(false, [], ["Body JSON inválido"], null), { status: 400 })
  }

  const parsed = assignSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      new Output(false, [], [parsed.error.issues[0]?.message ?? "Payload inválido"], null),
      { status: 400 },
    )
  }

  const result = await assignConversationUseCase.execute({
    access: resolved.access,
    conversationId,
    sdrProfileId: parsed.data.sdrProfileId,
    closerProfileId: parsed.data.closerProfileId,
    responsibleProfileId: parsed.data.responsibleProfileId,
  })

  return NextResponse.json(result.output, { status: result.status })
}
