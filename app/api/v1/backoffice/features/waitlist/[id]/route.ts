import { NextResponse, type NextRequest } from "next/server"
import { Output } from "@/lib/output"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { requireManagerAccess } from "@/app/api/v1/backoffice/utils/requireManagerAccess"
import { backofficeFeatureWaitlistUseCase } from "@/app/api/useCases/backofficeFeatureWaitlist/BackofficeFeatureWaitlistUseCase"

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await getBackofficeAccess(request)
    if (auth.error) {
      return NextResponse.json(auth.error, { status: auth.status })
    }
    const denied = requireManagerAccess(auth.access)
    if (denied) return denied

    const { id } = await params
    const output = await backofficeFeatureWaitlistUseCase.removeEntry(id)
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    console.error("[BackofficeFeaturesWaitlistDeleteRoute][DELETE]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao remover inscrito da lista de espera"], null),
      { status: 500 }
    )
  }
}
