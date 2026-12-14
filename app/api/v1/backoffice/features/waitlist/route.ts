import { NextResponse, type NextRequest } from "next/server"
import { Output } from "@/lib/output"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { backofficeFeatureWaitlistUseCase } from "@/app/api/useCases/backofficeFeatureWaitlist/BackofficeFeatureWaitlistUseCase"

export async function GET(request: NextRequest) {
  try {
    const auth = await getBackofficeAccess(request)
    if (auth.error) {
      return NextResponse.json(auth.error, { status: auth.status })
    }

    const featureId = request.nextUrl.searchParams.get("featureId")
    const output = await backofficeFeatureWaitlistUseCase.getOverview({
      featureId: featureId?.trim() || null,
    })

    return NextResponse.json(output, { status: output.isValid ? 200 : 500 })
  } catch (error) {
    console.error("[BackofficeFeaturesWaitlistRoute][GET]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao listar inscritos na lista de espera"], null),
      { status: 500 }
    )
  }
}
