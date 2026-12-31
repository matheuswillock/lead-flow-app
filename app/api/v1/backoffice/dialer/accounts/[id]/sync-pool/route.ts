import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { requireManagerAccess } from "@/app/api/v1/backoffice/utils/requireManagerAccess"
import { backofficeDialerUseCase } from "@/app/api/useCases/dialer/BackofficeDialerUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

const idSchema = z.string().uuid("Identificador de conta inválido.")

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  console.info("[BackofficeDialerSyncPoolRoute][POST] iniciado")
  try {
    const auth = await getBackofficeAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })
    const denied = requireManagerAccess(auth.access)
    if (denied) return denied

    const { id } = await context.params
    const parsedId = idSchema.safeParse(id)
    if (!parsedId.success) {
      return NextResponse.json(
        new Output(false, [], [parsedId.error.issues[0]?.message ?? "Identificador inválido."], null),
        { status: 400 },
      )
    }

    const output = await backofficeDialerUseCase.syncPoolFromProvider(
      parsedId.data,
      auth.access.profileId,
    )
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficeDialerSyncPoolRoute][POST]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao sincronizar pool da discadora."], null),
      { status: 500 },
    )
  }
}
