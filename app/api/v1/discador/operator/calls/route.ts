import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getTeamAccess } from "@/app/api/v1/utils/teamAccess"
import { dialerOperatorUseCase } from "@/app/api/useCases/dialer/DialerOperatorUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

const dialLeadSchema = z.object({
  leadId: z.string().uuid("Identificador do lead inválido."),
})

export async function POST(request: NextRequest) {
  console.info("[DialerOperatorCallsRoute][POST] iniciado")
  try {
    const auth = await getTeamAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })

    const rawBody = await request.json().catch(() => null)
    const parsed = dialLeadSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        new Output(false, [], [parsed.error.issues[0]?.message ?? "Lead inválido."], null),
        { status: 400 },
      )
    }

    const output = await dialerOperatorUseCase.dialLead(auth.access, parsed.data)
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[DialerOperatorCallsRoute][POST]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao iniciar discagem para o lead."], null),
      { status: 500 },
    )
  }
}
