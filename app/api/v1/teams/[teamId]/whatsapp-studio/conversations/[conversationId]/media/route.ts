import { NextResponse, type NextRequest } from "next/server"
import { Output } from "@/lib/output"
import { sendMessageUseCase } from "@/app/api/useCases/whatsappStudio/SendMessageUseCase"
import { resolveTeamScopedAccess } from "../../../utils/resolveTeamScopedAccess"

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ teamId: string; conversationId: string }> },
) {
  const { teamId, conversationId } = await context.params
  const resolved = await resolveTeamScopedAccess(request, teamId)
  if (resolved.errorResponse) return resolved.errorResponse

  let formData: FormData
  try {
    formData = await request.formData()
  } catch {
    return NextResponse.json(
      new Output(false, [], ["Não foi possível ler o arquivo enviado"], null),
      { status: 400 },
    )
  }

  const file = formData.get("file")
  if (!(file instanceof File)) {
    return NextResponse.json(
      new Output(false, [], ["Envie um arquivo no campo 'file'"], null),
      { status: 400 },
    )
  }

  const origin = formData.get("origin")
  const result = await sendMessageUseCase.uploadMedia({
    access: resolved.access,
    conversationId,
    file,
    ...(origin === "voice_recording" ? { origin } : {}),
  })

  return NextResponse.json(result.output, { status: result.status })
}
