import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getTeamAccess } from "@/app/api/v1/utils/teamAccess"
import { dialerOperatorUseCase } from "@/app/api/useCases/dialer/DialerOperatorUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

const upsertLeadSchema = z.object({
  leadId: z.string().uuid().nullable().optional(),
  name: z.string().min(2, "Informe o nome do lead.").max(180),
  phone: z.string().min(8, "Informe um telefone válido.").max(30),
  email: z.string().email("E-mail inválido.").nullable().optional().or(z.literal("")),
  notes: z.string().max(4000).nullable().optional(),
})

export async function GET(request: NextRequest) {
  console.info("[DialerOperatorLeadRoute][GET] iniciado")
  try {
    const auth = await getTeamAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })

    const phone = request.nextUrl.searchParams.get("phone") ?? ""
    const output = await dialerOperatorUseCase.findLeadByPhone(auth.access, phone)
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[DialerOperatorLeadRoute][GET]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao buscar lead pelo telefone."], null),
      { status: 500 },
    )
  }
}

export async function POST(request: NextRequest) {
  console.info("[DialerOperatorLeadRoute][POST] iniciado")
  try {
    const auth = await getTeamAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })

    const rawBody = await request.json().catch(() => null)
    const parsed = upsertLeadSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        new Output(false, [], [parsed.error.issues[0]?.message ?? "Dados inválidos."], null),
        { status: 400 },
      )
    }

    const output = await dialerOperatorUseCase.upsertLead(auth.access, {
      leadId: parsed.data.leadId ?? null,
      name: parsed.data.name,
      phone: parsed.data.phone,
      email: parsed.data.email || null,
      notes: parsed.data.notes ?? null,
    })
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[DialerOperatorLeadRoute][POST]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao salvar ficha do lead."], null),
      { status: 500 },
    )
  }
}
