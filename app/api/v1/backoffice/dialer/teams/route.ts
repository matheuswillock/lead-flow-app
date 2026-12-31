import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { requireManagerAccess } from "@/app/api/v1/backoffice/utils/requireManagerAccess"
import { backofficeDialerUseCase } from "@/app/api/useCases/dialer/BackofficeDialerUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

const upsertTeamConfigSchema = z.object({
  teamId: z.string().uuid("Identificador do time inválido."),
  providerAccountId: z.string().uuid("Identificador da conta inválido."),
  externalTeamId: z.number().int().positive("Identificador externo da equipe inválido."),
  supervisorToken: z.string().min(10, "Token de supervisor inválido.").max(500),
  agentServiceToken: z.string().min(10, "Token de agente inválido.").max(500),
  externalCampaignIds: z.array(z.number().int().positive()).default([]),
  displayName: z.string().max(120).nullable().optional(),
  isEnabled: z.boolean().optional(),
})

export async function GET(request: NextRequest) {
  console.info("[BackofficeDialerTeamsRoute][GET] iniciado")
  try {
    const auth = await getBackofficeAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })

    const output = await backofficeDialerUseCase.listTeamConfigs()
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficeDialerTeamsRoute][GET]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao listar times configurados na discadora."], null),
      { status: 500 },
    )
  }
}

export async function PUT(request: NextRequest) {
  console.info("[BackofficeDialerTeamsRoute][PUT] iniciado")
  try {
    const auth = await getBackofficeAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })
    const denied = requireManagerAccess(auth.access)
    if (denied) return denied

    const rawBody = await request.json().catch(() => null)
    const parsed = upsertTeamConfigSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        new Output(false, [], [parsed.error.issues[0]?.message ?? "Dados inválidos."], null),
        { status: 400 },
      )
    }

    const output = await backofficeDialerUseCase.upsertTeamConfig({
      ...parsed.data,
      actorProfileId: auth.access.profileId,
    })
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficeDialerTeamsRoute][PUT]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao salvar configuração do time na discadora."], null),
      { status: 500 },
    )
  }
}
