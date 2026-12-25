import { NextResponse, type NextRequest } from "next/server"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { backofficeWhatsAppStudioConfigUseCase } from "@/app/api/useCases/whatsappStudio/BackofficeWhatsAppStudioConfigUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

export async function GET(request: NextRequest) {
  try {
    const auth = await getBackofficeAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })

    const query = new URL(request.url).searchParams.get("q") ?? ""
    const output = await backofficeWhatsAppStudioConfigUseCase.searchUsers(query)

    return NextResponse.json(output, { status: 200 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficeWhatsAppStudioUsers][GET]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao buscar usuários"], null),
      { status: 500 },
    )
  }
}
