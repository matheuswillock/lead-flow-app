import { NextResponse, type NextRequest } from "next/server"
import { Output } from "@/lib/output"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { backofficeEventNotifierUseCase } from "@/app/api/useCases/backofficeEventNotifier/BackofficeEventNotifierUseCase"

export async function GET(request: NextRequest) {
  try {
    const auth = await getBackofficeAccess(request)
    if (auth.error) {
      return NextResponse.json(auth.error, { status: auth.status })
    }

    const output = await backofficeEventNotifierUseCase.getOverview()
    return NextResponse.json(output, { status: output.isValid ? 200 : 500 })
  } catch (error) {
    console.error("[BackofficeEventNotifierRoute][GET]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao buscar configuração do notificador"], null),
      { status: 500 }
    )
  }
}

export async function PUT(request: NextRequest) {
  try {
    const auth = await getBackofficeAccess(request)
    if (auth.error) {
      return NextResponse.json(auth.error, { status: auth.status })
    }
    if (!auth.access.fullAccess) {
      return NextResponse.json(
        new Output(false, [], ["Apenas administradores com acesso completo podem editar o notificador"], null),
        { status: 403 }
      )
    }

    const body = (await request.json().catch(() => null)) as {
      isEnabled?: unknown
      webhookUrl?: unknown
      bodyTemplate?: unknown
      signingSecret?: unknown
      clearSigningSecret?: unknown
    } | null

    if (!body || typeof body !== "object") {
      return NextResponse.json(new Output(false, [], ["Corpo da requisição inválido"], null), {
        status: 400,
      })
    }

    if (typeof body.isEnabled !== "boolean" || typeof body.bodyTemplate !== "string") {
      return NextResponse.json(
        new Output(false, [], ["Campos isEnabled e bodyTemplate são obrigatórios"], null),
        { status: 400 }
      )
    }

    const output = await backofficeEventNotifierUseCase.updateConfig({
      isEnabled: body.isEnabled,
      webhookUrl: typeof body.webhookUrl === "string" ? body.webhookUrl : null,
      bodyTemplate: body.bodyTemplate,
      signingSecret: typeof body.signingSecret === "string" ? body.signingSecret : undefined,
      clearSigningSecret: body.clearSigningSecret === true,
      updatedByBackofficeUserId: auth.access.backofficeUserId,
    })

    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    console.error("[BackofficeEventNotifierRoute][PUT]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao salvar configuração do notificador"], null),
      { status: 500 }
    )
  }
}
