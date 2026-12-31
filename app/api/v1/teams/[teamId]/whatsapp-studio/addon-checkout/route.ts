import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { getTeamAccess } from "@/app/api/v1/utils/teamAccess"
import { createWhatsAppStudioAddonCheckoutUseCase } from "@/app/api/useCases/whatsappStudio/CreateWhatsAppStudioAddonCheckoutUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

const bodySchema = z.object({
  billingType: z.enum(["PIX", "CREDIT_CARD"]).optional(),
  billingCycle: z.enum(["monthly", "quarterly", "semiannual", "annual"]).optional(),
})

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ teamId: string }> },
) {
  try {
    const { teamId } = await params
    const auth = await getTeamAccess(request)
    if (auth.error) {
      return NextResponse.json(auth.error, { status: auth.status })
    }
    if (auth.access.teamId !== teamId) {
      return NextResponse.json(
        new Output(false, [], ["Acesso negado para este time"], null),
        { status: 403 },
      )
    }

    const rawBody = await request.json().catch(() => ({}))
    const parsed = bodySchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        new Output(false, [], ["Dados inválidos para iniciar o checkout"], null),
        { status: 400 },
      )
    }

    const output = await createWhatsAppStudioAddonCheckoutUseCase.execute({
      access: auth.access,
      billingType: parsed.data.billingType,
      billingCycle: parsed.data.billingCycle,
    })

    if (!output.isValid) {
      const status = output.errorMessages[0]?.includes("Master") ? 403 : 400
      return NextResponse.json(output, { status })
    }

    return NextResponse.json(output, { status: 201 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[WhatsAppStudioAddonCheckout][POST]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao iniciar checkout do WhatsApp Studio"], null),
      { status: 500 },
    )
  }
}
