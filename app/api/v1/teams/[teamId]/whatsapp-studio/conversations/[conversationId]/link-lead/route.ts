import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { Output } from "@/lib/output"
import { linkConversationLeadUseCase } from "@/app/api/useCases/whatsappStudio/LinkConversationLeadUseCase"
import { resolveTeamScopedAccess } from "../../../utils/resolveTeamScopedAccess"

const linkLeadSchema = z.object({
  leadId: z.string().uuid().nullable(),
  action: z.enum(["link", "unlink"]).optional(),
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

  const parsed = linkLeadSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      new Output(false, [], [parsed.error.issues[0]?.message ?? "Payload inválido"], null),
      { status: 400 },
    )
  }

  const result = await linkConversationLeadUseCase.execute({
    access: resolved.access,
    conversationId,
    leadId: parsed.data.leadId,
    action: parsed.data.action,
  })

  return NextResponse.json(result.output, { status: result.status })
}
