import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { requireManagerAccess } from "@/app/api/v1/backoffice/utils/requireManagerAccess"
import { backofficeDialerUseCase } from "@/app/api/useCases/dialer/BackofficeDialerUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

const seatIdSchema = z.string().uuid("Identificador da licença inválido.")
const revokeBodySchema = z.object({
  returnToPool: z.boolean().optional(),
  reason: z.string().max(300).optional(),
})

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ seatId: string }> },
) {
  console.info("[BackofficeDialerRevokeSeatRoute][POST] iniciado")
  try {
    const auth = await getBackofficeAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })
    const denied = requireManagerAccess(auth.access)
    if (denied) return denied

    const { seatId } = await context.params
    const parsedSeatId = seatIdSchema.safeParse(seatId)
    if (!parsedSeatId.success) {
      return NextResponse.json(
        new Output(
          false,
          [],
          [parsedSeatId.error.issues[0]?.message ?? "Identificador inválido."],
          null,
        ),
        { status: 400 },
      )
    }

    const rawBody = await request.json().catch(() => ({}))
    const parsedBody = revokeBodySchema.safeParse(rawBody)
    if (!parsedBody.success) {
      return NextResponse.json(
        new Output(false, [], ["Dados inválidos para revogação da licença."], null),
        { status: 400 },
      )
    }

    const output = await backofficeDialerUseCase.revokeSeat({
      seatId: parsedSeatId.data,
      actorProfileId: auth.access.profileId,
      returnToPool: parsedBody.data.returnToPool,
      reason: parsedBody.data.reason,
    })
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficeDialerRevokeSeatRoute][POST]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao revogar licença da discadora."], null),
      { status: 500 },
    )
  }
}
