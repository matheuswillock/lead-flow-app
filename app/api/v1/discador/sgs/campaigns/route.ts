import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getTeamAccess } from "@/app/api/v1/utils/teamAccess"
import { dialerSgsUseCase } from "@/app/api/useCases/dialer/DialerSgsUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { resolveSgsResponse } from "../sgsRouteHelper"

const createCampaignSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome da campanha.").max(120),
  allowsManual: z.boolean().default(true),
  isPredictive: z.boolean().default(false),
  acwTimeout: z.number().int().min(0).max(600).nullable().optional(),
})

export async function GET(request: NextRequest) {
  console.info("[DialerSgsCampaignsRoute][GET] iniciado")
  try {
    const auth = await getTeamAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })

    const output = await dialerSgsUseCase.listCampaigns(auth.access)
    return resolveSgsResponse(output)
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[DialerSgsCampaignsRoute][GET]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao listar campanhas da discadora."], null),
      { status: 500 },
    )
  }
}

export async function POST(request: NextRequest) {
  console.info("[DialerSgsCampaignsRoute][POST] iniciado")
  try {
    const auth = await getTeamAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })

    const rawBody = await request.json().catch(() => null)
    const parsed = createCampaignSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        new Output(false, [], [parsed.error.issues[0]?.message ?? "Dados da campanha inválidos."], null),
        { status: 400 },
      )
    }

    const output = await dialerSgsUseCase.createCampaign(auth.access, parsed.data)
    return resolveSgsResponse(output)
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[DialerSgsCampaignsRoute][POST]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao criar campanha na discadora."], null),
      { status: 500 },
    )
  }
}
