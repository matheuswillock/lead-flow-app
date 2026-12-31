import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getTeamAccess } from "@/app/api/v1/utils/teamAccess"
import { dialerOperatorUseCase } from "@/app/api/useCases/dialer/DialerOperatorUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

const proxySchema = z.object({
  method: z.enum(["GET", "POST", "PUT", "DELETE"]),
  path: z.string().min(1).max(160),
  body: z.record(z.string(), z.unknown()).optional(),
  query: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
})

export async function POST(request: NextRequest) {
  console.info("[DialerOperatorProxyRoute][POST] iniciado")
  try {
    const auth = await getTeamAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })

    const rawBody = await request.json().catch(() => null)
    const parsed = proxySchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        new Output(false, [], [parsed.error.issues[0]?.message ?? "Requisição inválida."], null),
        { status: 400 },
      )
    }

    const output = await dialerOperatorUseCase.proxyAction(auth.access, parsed.data)
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[DialerOperatorProxyRoute][POST]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao executar ação na discadora."], null),
      { status: 500 },
    )
  }
}
