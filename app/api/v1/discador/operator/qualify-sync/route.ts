import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getTeamAccess } from "@/app/api/v1/utils/teamAccess"
import { dialerOperatorUseCase } from "@/app/api/useCases/dialer/DialerOperatorUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

const qualifySyncSchema = z.object({
  leadId: z.string().uuid().nullable().optional(),
  phone: z.string().max(40).nullable().optional(),
  callId: z.string().max(120).nullable().optional(),
  qualificationName: z.string().max(160).nullable().optional(),
  isConversion: z.boolean().optional(),
  scheduleAt: z.string().max(64).nullable().optional(),
  note: z.string().max(2000).nullable().optional(),
})

export async function POST(request: NextRequest) {
  console.info("[DialerOperatorQualifySyncRoute][POST] iniciado")
  try {
    const auth = await getTeamAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })

    const rawBody = await request.json().catch(() => null)
    const parsed = qualifySyncSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        new Output(
          false,
          [],
          [parsed.error.issues[0]?.message ?? "Dados inválidos para sincronização da qualificação."],
          null,
        ),
        { status: 400 },
      )
    }

    const output = await dialerOperatorUseCase.syncQualificationToLead(auth.access, parsed.data)
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[DialerOperatorQualifySyncRoute][POST]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao sincronizar qualificação com o lead."], null),
      { status: 500 },
    )
  }
}
