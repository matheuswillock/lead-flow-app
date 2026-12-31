import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getTeamAccess } from "@/app/api/v1/utils/teamAccess"
import { dialerSgsUseCase } from "@/app/api/useCases/dialer/DialerSgsUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"
import { resolveSgsResponse } from "../../sgsRouteHelper"

const updateCampaignSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  allowsManual: z.boolean().optional(),
  paused: z.boolean().optional(),
  acwTimeout: z.number().int().min(0).max(600).nullable().optional(),
})

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ campaignId: string }> },
) {
  console.info("[DialerSgsCampaignByIdRoute][PATCH] iniciado")
  try {
    const auth = await getTeamAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })

    const { campaignId } = await context.params
    const numericId = Number(campaignId)
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json(
        new Output(false, [], ["Identificador de campanha inválido."], null),
        { status: 400 },
      )
    }

    const rawBody = await request.json().catch(() => null)
    const parsed = updateCampaignSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        new Output(false, [], [parsed.error.issues[0]?.message ?? "Payload inválido."], null),
        { status: 400 },
      )
    }

    const output = await dialerSgsUseCase.updateCampaign(auth.access, numericId, parsed.data)
    return resolveSgsResponse(output)
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[DialerSgsCampaignByIdRoute][PATCH]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao atualizar campanha da discadora."], null),
      { status: 500 },
    )
  }
}
