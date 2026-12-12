import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { Output } from "@/lib/output"
import { listConversationsUseCase } from "@/app/api/useCases/whatsappStudio/ListConversationsUseCase"
import { startOrGetConversationUseCase } from "@/app/api/useCases/whatsappStudio/StartOrGetConversationUseCase"
import { resolveTeamScopedAccess } from "../utils/resolveTeamScopedAccess"

const startConversationSchema = z
  .object({
    leadId: z.string().uuid().nullable().optional(),
    phone: z.string().trim().max(40).nullable().optional(),
    initialMessage: z.string().trim().max(4096).nullable().optional(),
  })
  .refine((data) => Boolean(data.leadId || data.phone), {
    message: "Informe um leadId ou phone para iniciar a conversa",
  })

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ teamId: string }> },
) {
  const { teamId } = await context.params
  const resolved = await resolveTeamScopedAccess(request, teamId)
  if (resolved.errorResponse) return resolved.errorResponse

  const url = new URL(request.url)
  const rawLimit = url.searchParams.get("limit")
  const parsedLimit = rawLimit ? Number.parseInt(rawLimit, 10) : undefined

  const result = await listConversationsUseCase.listConversations({
    access: resolved.access,
    search: url.searchParams.get("search") ?? undefined,
    leadId: url.searchParams.get("leadId") ?? undefined,
    cursor: url.searchParams.get("cursor") ?? undefined,
    limit: Number.isFinite(parsedLimit) ? parsedLimit : undefined,
  })

  return NextResponse.json(result.output, { status: result.status })
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ teamId: string }> },
) {
  const { teamId } = await context.params
  const resolved = await resolveTeamScopedAccess(request, teamId)
  if (resolved.errorResponse) return resolved.errorResponse

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json(new Output(false, [], ["Body JSON inválido"], null), { status: 400 })
  }

  const parsed = startConversationSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      new Output(false, [], [parsed.error.issues[0]?.message ?? "Payload inválido"], null),
      { status: 400 },
    )
  }

  const result = await startOrGetConversationUseCase.execute({
    access: resolved.access,
    leadId: parsed.data.leadId,
    phone: parsed.data.phone,
    initialMessage: parsed.data.initialMessage,
  })

  return NextResponse.json(result.output, { status: result.status })
}
