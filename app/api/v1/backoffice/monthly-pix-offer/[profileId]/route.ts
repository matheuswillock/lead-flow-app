import { NextResponse, type NextRequest } from "next/server"
import { Output } from "@/lib/output"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { requireManagerAccess } from "@/app/api/v1/backoffice/utils/requireManagerAccess"
import { backofficeMonthlyPixOfferUseCase } from "@/app/api/useCases/backofficeMonthlyPixOffer/BackofficeMonthlyPixOfferUseCase"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

interface RouteParams {
  params: Promise<{ profileId: string }>
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  try {
    const result = await getBackofficeAccess(request)
    if (result.error) {
      return NextResponse.json(result.error, { status: result.status })
    }
    const denied = requireManagerAccess(result.access)
    if (denied) return denied

    const { profileId } = await params
    const body = (await request.json().catch(() => ({}))) as { enabled?: unknown }
    if (typeof body.enabled !== "boolean") {
      return NextResponse.json(
        new Output(false, [], ["Informe o campo enabled como booleano"], null),
        { status: 400 },
      )
    }

    const output = await backofficeMonthlyPixOfferUseCase.setEnabled({
      profileId,
      enabled: body.enabled,
    })
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficeMonthlyPixOfferRoute][PATCH]", error)
    return NextResponse.json(new Output(false, [], ["Erro interno"], null), { status: 500 })
  }
}
