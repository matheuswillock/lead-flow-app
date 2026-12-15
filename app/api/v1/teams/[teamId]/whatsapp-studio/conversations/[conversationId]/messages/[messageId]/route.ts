import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { Output } from "@/lib/output"
import { editMessageUseCase } from "@/app/api/useCases/whatsappStudio/EditMessageUseCase"
import { deleteMessageUseCase } from "@/app/api/useCases/whatsappStudio/DeleteMessageUseCase"
import { resolveTeamScopedAccess } from "../../../../utils/resolveTeamScopedAccess"

const editMessageSchema = z.object({
  content: z.string().trim().min(1, "Informe o novo texto da mensagem").max(4096),
})

type RouteContext = { params: Promise<{ teamId: string; messageId: string }> }

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { teamId, messageId } = await context.params
  const resolved = await resolveTeamScopedAccess(request, teamId)
  if (resolved.errorResponse) return resolved.errorResponse

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(new Output(false, [], ["Body JSON inválido"], null), { status: 400 })
  }

  const parsed = editMessageSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      new Output(false, [], [parsed.error.issues[0]?.message ?? "Payload inválido"], null),
      { status: 400 },
    )
  }

  const result = await editMessageUseCase.execute({
    access: resolved.access,
    messageId,
    text: parsed.data.content,
  })
  return NextResponse.json(result.output, { status: result.status })
}

export async function DELETE(request: NextRequest, context: RouteContext) {
  const { teamId, messageId } = await context.params
  const resolved = await resolveTeamScopedAccess(request, teamId)
  if (resolved.errorResponse) return resolved.errorResponse

  const result = await deleteMessageUseCase.execute({ access: resolved.access, messageId })
  return NextResponse.json(result.output, { status: result.status })
}
