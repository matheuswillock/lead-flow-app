import { NextResponse, type NextRequest } from "next/server"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { backofficeDialerUseCase } from "@/app/api/useCases/dialer/BackofficeDialerUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

export async function GET(request: NextRequest) {
  console.info("[BackofficeDialerMatrixRoute][GET] iniciado")
  try {
    const auth = await getBackofficeAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })

    const output = await backofficeDialerUseCase.getCrossTeamMatrix()
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficeDialerMatrixRoute][GET]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao carregar matriz comparativa da discadora."], null),
      { status: 500 },
    )
  }
}
