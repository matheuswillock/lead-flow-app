import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { backofficeDialerUseCase } from "@/app/api/useCases/dialer/BackofficeDialerUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

const querySchema = z.object({
  providerAccountId: z.string().uuid().optional(),
  teamId: z.string().uuid().optional(),
  status: z.enum(["AVAILABLE", "ASSIGNED", "SUSPENDED", "REVOKED"]).optional(),
})

export async function GET(request: NextRequest) {
  console.info("[BackofficeDialerSeatsRoute][GET] iniciado")
  try {
    const auth = await getBackofficeAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })

    const parsed = querySchema.safeParse({
      providerAccountId: request.nextUrl.searchParams.get("providerAccountId") || undefined,
      teamId: request.nextUrl.searchParams.get("teamId") || undefined,
      status: request.nextUrl.searchParams.get("status") || undefined,
    })
    if (!parsed.success) {
      return NextResponse.json(
        new Output(false, [], ["Filtros de consulta inválidos."], null),
        { status: 400 },
      )
    }

    const output = await backofficeDialerUseCase.listSeats(parsed.data)
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficeDialerSeatsRoute][GET]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao listar licenças da discadora."], null),
      { status: 500 },
    )
  }
}
