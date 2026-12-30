import { NextResponse, type NextRequest } from "next/server"
import { Output } from "@/lib/output"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { requireManagerAccess } from "@/app/api/v1/backoffice/utils/requireManagerAccess"
import { backofficeInvoiceExternalPaymentUseCase } from "@/app/api/useCases/backoffice/backofficeInvoiceExternalPaymentComposition"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

/** Recebe um comprovante por requisição: cinco juntos passariam do limite de corpo das funções. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const result = await getBackofficeAccess(request)
    if (result.error) return NextResponse.json(result.error, { status: result.status })
    const denied = requireManagerAccess(result.access)
    if (denied) return denied

    const form = await request.formData().catch(() => null)
    const proof = form?.get("proof")
    if (!(proof instanceof File)) {
      return NextResponse.json(new Output(false, [], ["Envie o arquivo do comprovante"], null), { status: 400 })
    }

    const { id } = await params
    const output = await backofficeInvoiceExternalPaymentUseCase.uploadProof(id, proof)
    return NextResponse.json(output, { status: output.isValid ? 201 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficePaymentProofsRoute][POST]", error)
    return NextResponse.json(new Output(false, [], ["Erro interno"], null), { status: 500 })
  }
}
