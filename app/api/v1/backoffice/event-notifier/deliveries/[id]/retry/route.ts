import { NextResponse, type NextRequest } from "next/server"
import { Output } from "@/lib/output"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { backofficeEventNotifierUseCase } from "@/app/api/useCases/backofficeEventNotifier/BackofficeEventNotifierUseCase"

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getBackofficeAccess(request)
    if (auth.error) {
      return NextResponse.json(auth.error, { status: auth.status })
    }
    if (!auth.access.fullAccess) {
      return NextResponse.json(
        new Output(false, [], ["Apenas administradores com acesso completo podem reenviar entregas"], null),
        { status: 403 }
      )
    }

    const { id } = await context.params
    const output = await backofficeEventNotifierUseCase.retryDelivery(id)
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    console.error("[BackofficeEventNotifierRetryRoute][POST]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao reenviar entrega do webhook"], null),
      { status: 500 }
    )
  }
}
