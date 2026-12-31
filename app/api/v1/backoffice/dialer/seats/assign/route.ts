import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { requireManagerAccess } from "@/app/api/v1/backoffice/utils/requireManagerAccess"
import { backofficeDialerUseCase } from "@/app/api/useCases/dialer/BackofficeDialerUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

const assignSeatSchema = z.object({
  seatId: z.string().uuid("Identificador da licença inválido."),
  teamId: z.string().uuid("Identificador do time inválido."),
  profileId: z.string().uuid("Identificador do operador inválido."),
})

export async function POST(request: NextRequest) {
  console.info("[BackofficeDialerAssignSeatRoute][POST] iniciado")
  try {
    const auth = await getBackofficeAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })
    const denied = requireManagerAccess(auth.access)
    if (denied) return denied

    const rawBody = await request.json().catch(() => null)
    const parsed = assignSeatSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        new Output(false, [], [parsed.error.issues[0]?.message ?? "Dados inválidos."], null),
        { status: 400 },
      )
    }

    const output = await backofficeDialerUseCase.assignSeat({
      ...parsed.data,
      actorProfileId: auth.access.profileId,
    })
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficeDialerAssignSeatRoute][POST]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao vincular licença da discadora."], null),
      { status: 500 },
    )
  }
}
