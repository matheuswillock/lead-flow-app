import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getTeamAccess } from "@/app/api/v1/utils/teamAccess"
import { dialerSgsUseCase } from "@/app/api/useCases/dialer/DialerSgsUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { resolveSgsResponse } from "../sgsRouteHelper"

const callsQuerySchema = z.object({
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  search: z.string().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
})

export async function GET(request: NextRequest) {
  console.info("[DialerSgsCallsRoute][GET] iniciado")
  try {
    const auth = await getTeamAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })

    const sp = request.nextUrl.searchParams
    const parsed = callsQuerySchema.safeParse({
      from: sp.get("from") || undefined,
      to: sp.get("to") || undefined,
      search: sp.get("search") || undefined,
      page: sp.get("page") || undefined,
      pageSize: sp.get("pageSize") || undefined,
    })

    if (!parsed.success) {
      return NextResponse.json(
        new Output(false, [], ["Parâmetros inválidos para listagem de ligações."], null),
        { status: 400 },
      )
    }

    const output = await dialerSgsUseCase.listCalls(auth.access, parsed.data)
    return resolveSgsResponse(output)
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[DialerSgsCallsRoute][GET]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao listar ligações da discadora."], null),
      { status: 500 },
    )
  }
}
