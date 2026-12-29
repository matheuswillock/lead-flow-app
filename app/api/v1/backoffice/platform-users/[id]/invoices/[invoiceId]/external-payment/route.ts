import { NextResponse, type NextRequest } from "next/server"
import { Output } from "@/lib/output"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { requireManagerAccess } from "@/app/api/v1/backoffice/utils/requireManagerAccess"
import { backofficeInvoiceExternalPaymentUseCase } from "@/app/api/useCases/backoffice/backofficeInvoiceExternalPaymentComposition"
import type { InvoiceExternalPaymentInput } from "@/app/api/useCases/backoffice/IBackofficeInvoiceExternalPaymentUseCase"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "")

/** Aceita `multipart/form-data` (com o arquivo do comprovante) ou JSON (com um link). */
async function readInput(request: NextRequest): Promise<InvoiceExternalPaymentInput> {
  if (request.headers.get("content-type")?.includes("multipart/form-data")) {
    const form = await request.formData()
    const proof = form.get("proof")
    return {
      reference: text(form.get("reference")),
      proofFile: proof instanceof File ? proof : null,
      proofUrl: null,
      paidAt: text(form.get("paidAt")) || null,
    }
  }
  const body = await request.json().catch(() => null)
  return {
    reference: text(body?.reference),
    proofFile: null,
    proofUrl: text(body?.proofUrl) || null,
    paidAt: text(body?.paidAt) || null,
  }
}

export async function POST(
  request: NextRequest,
  {
    params,
  }: {
    params: Promise<{ id: string; invoiceId: string }>
  }
) {
  try {
    const result = await getBackofficeAccess(request)
    if (result.error) {
      return NextResponse.json(result.error, { status: result.status })
    }

    const denied = requireManagerAccess(result.access)
    if (denied) return denied

    const input = await readInput(request)
    if (!input.reference) {
      return NextResponse.json(
        new Output(false, [], ["Informe a referência do pagamento externo"], null),
        { status: 400 }
      )
    }

    const { id, invoiceId } = await params
    const actor = {
      profileId: result.access.profileId,
      backofficeUserId: result.access.backofficeUserId,
      backofficeEmail: result.access.backofficeEmail,
    }

    const output = await backofficeInvoiceExternalPaymentUseCase.markPaid(id, invoiceId, input, actor)

    if (output.isValid) {
      return NextResponse.json(output, { status: 200 })
    }

    const notFound = output.errorMessages.some(
      (message) =>
        message.toLowerCase().includes("não encontrada") ||
        message.toLowerCase().includes("não encontrado")
    )

    return NextResponse.json(output, { status: notFound ? 404 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficePlatformUserInvoiceExternalPaymentRoute][POST]", error)
    return NextResponse.json(new Output(false, [], ["Erro interno"], null), { status: 500 })
  }
}
