import { NextResponse, type NextRequest } from "next/server"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { backofficeBethaniaUseCase } from "@/app/api/useCases/backofficeBethania/BackofficeBethaniaUseCase"

export async function POST(request: NextRequest) {
  const access = await getBackofficeAccess(request)
  if (access.error) return NextResponse.json(access.error, { status: access.status })
  try {
    const output = await backofficeBethaniaUseCase.execute({
      operation: "generate-sender-secret",
      actorProfileId: access.access.profileId,
    })
    if (!output.isValid) {
      return NextResponse.json(
        { error: output.errorMessages[0] ?? "Erro interno" },
        { status: output.result?.status ?? 500 },
      )
    }
    return NextResponse.json(output.result)
  } catch (error) {
    console.error("[BackofficeBethaniaSenderSecretRoute][POST]", error)
    return NextResponse.json({ error: "Erro interno" }, { status: 500 })
  }
}
