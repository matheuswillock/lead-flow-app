import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { Output } from "@/lib/output"
import { sendMessageUseCase } from "@/app/api/useCases/whatsappStudio/SendMessageUseCase"
import { resolveTeamScopedAccess } from "../../../utils/resolveTeamScopedAccess"

const sendMessageSchema = z.object({
  type: z.enum(["text", "image", "audio", "video", "document"]).default("text"),
  content: z.string().max(4096).nullable().optional(),
  mediaUrl: z.string().url().nullable().optional(),
  fileName: z.string().max(255).nullable().optional(),
  mimeType: z.string().max(120).nullable().optional(),
  replyToMessageId: z.string().uuid().nullable().optional(),
})

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ teamId: string; conversationId: string }> },
) {
  const { teamId, conversationId } = await context.params
  const resolved = await resolveTeamScopedAccess(request, teamId)
  if (resolved.errorResponse) return resolved.errorResponse

  const url = new URL(request.url)
  const rawLimit = url.searchParams.get("limit")
  const parsedLimit = rawLimit ? Number.parseInt(rawLimit, 10) : undefined

  const result = await sendMessageUseCase.listMessages({
    access: resolved.access,
    conversationId,
    cursor: url.searchParams.get("cursor") ?? undefined,
    limit: Number.isFinite(parsedLimit) ? parsedLimit : undefined,
  })

  return NextResponse.json(result.output, { status: result.status })
}

export async function POST(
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

  const parsed = sendMessageSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      new Output(false, [], [parsed.error.issues[0]?.message ?? "Payload inválido"], null),
      { status: 400 },
    )
  }

  const result = await sendMessageUseCase.sendMessage({
    access: resolved.access,
    conversationId,
    type: parsed.data.type,
    content: parsed.data.content,
    mediaUrl: parsed.data.mediaUrl,
    fileName: parsed.data.fileName,
    mimeType: parsed.data.mimeType,
    replyToMessageId: parsed.data.replyToMessageId,
  })

  return NextResponse.json(result.output, { status: result.status })
}
