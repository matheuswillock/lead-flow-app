import { NextResponse, type NextRequest, connection } from "next/server"
import { Output } from "@/lib/output"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { backofficeInvoiceExternalPaymentUseCase } from "@/app/api/useCases/backoffice/backofficeInvoiceExternalPaymentComposition"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

/** Abre o comprovante: confere o acesso ao backoffice e redireciona para um link temporário. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; fileName: string }> }
) {
  await connection()

  try {
    const result = await getBackofficeAccess(request)
    if (result.error) {
      return NextResponse.json(result.error, { status: result.status })
    }

    const { id, fileName } = await params
    const output = await backofficeInvoiceExternalPaymentUseCase.getProofUrl(id, fileName)
    if (!output.isValid) return NextResponse.json(output, { status: 404 })
    return NextResponse.redirect(output.result.url, {
      status: 302,
      headers: { "Cache-Control": "private, no-store" },
    })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficePaymentProofRoute][GET]", error)
    return NextResponse.json(new Output(false, [], ["Erro interno"], null), { status: 500 })
  }
}
