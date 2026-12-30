import { NextResponse, type NextRequest } from "next/server"
import { processLiveKitWebhookUseCase } from "@/app/api/useCases/studioMeet/StudioMeetComposition"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { Output } from "@/lib/output"

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text()
    const authHeader = request.headers.get("authorization")
    const output = await processLiveKitWebhookUseCase.execute(rawBody, authHeader)

    return NextResponse.json(output, { status: output.isValid ? 200 : 401 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[LiveKitWebhookRoute][POST]", error)
    return NextResponse.json(new Output(false, [], ["Erro ao processar webhook LiveKit."], null), {
      status: 500,
    })
  }
}
