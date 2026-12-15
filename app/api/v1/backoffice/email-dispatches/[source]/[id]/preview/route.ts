import { NextResponse, type NextRequest, connection } from "next/server"
import { Output } from "@/lib/output"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { backofficeEmailDispatchLogsUseCase } from "@/app/api/useCases/backofficeEmailDispatchLogs/BackofficeEmailDispatchLogsUseCase"
import type { BackofficeUnifiedEmailSource } from "@/app/api/useCases/backofficeEmailDispatchLogs/IBackofficeEmailDispatchLogsUseCase"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ source: string; id: string }> }
) {
  await connection()

  try {
    console.info("[BackofficeEmailDispatchPreviewRoute][GET] iniciado")

    const accessResult = await getBackofficeAccess(request)
    if (accessResult.error) {
      return NextResponse.json(accessResult.error, { status: accessResult.status })
    }

    const { source, id } = await params
    const output = await backofficeEmailDispatchLogsUseCase.getPreview(
      source as BackofficeUnifiedEmailSource,
      id
    )

    const status = output.isValid
      ? 200
      : output.errorMessages.includes("Registro de e-mail não encontrado")
        ? 404
        : 400

    return NextResponse.json(output, { status })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficeEmailDispatchPreviewRoute][GET]", error)
    return NextResponse.json(new Output(false, [], ["Erro interno"], null), { status: 500 })
  }
}
