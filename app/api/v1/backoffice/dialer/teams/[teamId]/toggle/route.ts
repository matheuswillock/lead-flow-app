import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { requireManagerAccess } from "@/app/api/v1/backoffice/utils/requireManagerAccess"
import { backofficeDialerUseCase } from "@/app/api/useCases/dialer/BackofficeDialerUseCase"
import { Output } from "@/lib/output"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

const teamIdSchema = z.string().uuid("Identificador do time inválido.")
const toggleBodySchema = z.object({
  isEnabled: z.boolean(),
})

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ teamId: string }> },
) {
  console.info("[BackofficeDialerTeamToggleRoute][PATCH] iniciado")
  try {
    const auth = await getBackofficeAccess(request)
    if (auth.error) return NextResponse.json(auth.error, { status: auth.status })
    const denied = requireManagerAccess(auth.access)
    if (denied) return denied

    const { teamId } = await context.params
    const parsedTeamId = teamIdSchema.safeParse(teamId)
    if (!parsedTeamId.success) {
      return NextResponse.json(
        new Output(
          false,
          [],
          [parsedTeamId.error.issues[0]?.message ?? "Identificador inválido."],
          null,
        ),
        { status: 400 },
      )
    }

    const rawBody = await request.json().catch(() => null)
    const parsedBody = toggleBodySchema.safeParse(rawBody)
    if (!parsedBody.success) {
      return NextResponse.json(
        new Output(false, [], ["Informe o campo isEnabled corretamente."], null),
        { status: 400 },
      )
    }

    const output = await backofficeDialerUseCase.toggleTeamDialer({
      teamId: parsedTeamId.data,
      isEnabled: parsedBody.data.isEnabled,
      actorProfileId: auth.access.profileId,
    })
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficeDialerTeamToggleRoute][PATCH]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao alterar status da discadora do time."], null),
      { status: 500 },
    )
  }
}
