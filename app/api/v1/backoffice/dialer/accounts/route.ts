import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { requireManagerAccess } from "@/app/api/v1/backoffice/utils/requireManagerAccess"
import { backofficeDialerUseCase } from "@/app/api/useCases/dialer/BackofficeDialerUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

const upsertAccountSchema = z.object({
  providerKey: z.string().min(2).max(60),
  accountLabel: z.string().min(2).max(120),
  subdomain: z.string().min(2).max(100),
  sipDomain: z.string().min(3).max(200),
  sipWssUrl: z.string().url("Endereço WSS inválido.").nullable().optional(),
  masterToken: z.string().min(10, "Token mestre inválido.").max(500),
  webhookSecret: z.string().min(12, "Segredo do webhook muito curto.").max(256).nullable().optional(),
  isActive: z.boolean().optional(),
  maxSeats: z.number().int().min(0).optional(),
  maxCampaigns: z.number().int().min(0).optional(),
})

export async function GET(request: NextRequest) {
  console.info("[BackofficeDialerAccountsRoute][GET] iniciado")
  try {
    const auth = await getBackofficeAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })

    const output = await backofficeDialerUseCase.listProviderAccounts()
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficeDialerAccountsRoute][GET]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao listar contas da discadora."], null),
      { status: 500 },
    )
  }
}

export async function POST(request: NextRequest) {
  console.info("[BackofficeDialerAccountsRoute][POST] iniciado")
  try {
    const auth = await getBackofficeAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })
    const denied = requireManagerAccess(auth.access)
    if (denied) return denied

    const rawBody = await request.json().catch(() => null)
    const parsed = upsertAccountSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        new Output(false, [], [parsed.error.issues[0]?.message ?? "Dados inválidos."], null),
        { status: 400 },
      )
    }

    const output = await backofficeDialerUseCase.upsertProviderAccount({
      ...parsed.data,
      actorProfileId: auth.access.profileId,
    })
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficeDialerAccountsRoute][POST]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao salvar conta da discadora."], null),
      { status: 500 },
    )
  }
}
