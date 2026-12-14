import { NextResponse, type NextRequest } from "next/server"
import { Output } from "@/lib/output"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { backofficeEventNotifierUseCase } from "@/app/api/useCases/backofficeEventNotifier/BackofficeEventNotifierUseCase"
import {
  BACKOFFICE_NOTIFIER_EVENT_KEYS,
  type BackofficeEventKey,
} from "@/app/api/useCases/backofficeEventNotifier/IBackofficeEventNotifierUseCase"

function parseEventKey(value: unknown): BackofficeEventKey | undefined {
  if (typeof value !== "string") return undefined
  return (BACKOFFICE_NOTIFIER_EVENT_KEYS as readonly string[]).includes(value)
    ? (value as BackofficeEventKey)
    : undefined
}

export async function GET(request: NextRequest) {
  try {
    const auth = await getBackofficeAccess(request)
    if (auth.error) {
      return NextResponse.json(auth.error, { status: auth.status })
    }

    const eventKeyParam = request.nextUrl.searchParams.get("eventKey")
    const eventKey = parseEventKey(eventKeyParam) ?? null

    const output = await backofficeEventNotifierUseCase.getOverview(eventKey)
    return NextResponse.json(output, { status: output.isValid ? 200 : 500 })
  } catch (error) {
    console.error("[BackofficeEventNotifierRoute][GET]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao buscar configuração da central de notificações"], null),
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await getBackofficeAccess(request)
    if (auth.error) {
      return NextResponse.json(auth.error, { status: auth.status })
    }
    if (!auth.access.fullAccess) {
      return NextResponse.json(
        new Output(false, [], ["Apenas administradores com acesso completo podem criar webhooks"], null),
        { status: 403 }
      )
    }

    const body = (await request.json().catch(() => null)) as {
      eventKey?: unknown
      name?: unknown
      isEnabled?: unknown
      webhookUrl?: unknown
      bodyTemplate?: unknown
      signingSecret?: unknown
    } | null

    const eventKey = parseEventKey(body?.eventKey)
    if (!eventKey || typeof body?.isEnabled !== "boolean" || typeof body?.bodyTemplate !== "string") {
      return NextResponse.json(
        new Output(false, [], ["Campos eventKey válido, isEnabled e bodyTemplate são obrigatórios"], null),
        { status: 400 }
      )
    }

    const output = await backofficeEventNotifierUseCase.createConfig({
      eventKey,
      name: typeof body.name === "string" ? body.name : "Webhook principal",
      isEnabled: body.isEnabled,
      webhookUrl: typeof body.webhookUrl === "string" ? body.webhookUrl : null,
      bodyTemplate: body.bodyTemplate,
      signingSecret: typeof body.signingSecret === "string" ? body.signingSecret : undefined,
      updatedByBackofficeUserId: auth.access.backofficeUserId,
    })

    return NextResponse.json(output, { status: output.isValid ? 201 : 400 })
  } catch (error) {
    console.error("[BackofficeEventNotifierRoute][POST]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao criar webhook na central de notificações"], null),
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
      id?: unknown
      eventKey?: unknown
      name?: unknown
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
      id: typeof body.id === "string" ? body.id : undefined,
      eventKey: parseEventKey(body.eventKey),
      name: typeof body.name === "string" ? body.name : undefined,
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

export async function DELETE(request: NextRequest) {
  try {
    const auth = await getBackofficeAccess(request)
    if (auth.error) {
      return NextResponse.json(auth.error, { status: auth.status })
    }
    if (!auth.access.fullAccess) {
      return NextResponse.json(
        new Output(false, [], ["Apenas administradores com acesso completo podem remover webhooks"], null),
        { status: 403 }
      )
    }

    const idFromQuery = request.nextUrl.searchParams.get("id")
    const body = idFromQuery
      ? null
      : ((await request.json().catch(() => null)) as { id?: unknown } | null)
    const id = idFromQuery || (typeof body?.id === "string" ? body.id : "")

    if (!id.trim()) {
      return NextResponse.json(
        new Output(false, [], ["ID do webhook é obrigatório"], null),
        { status: 400 }
      )
    }

    const output = await backofficeEventNotifierUseCase.deleteConfig(id.trim())
    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    console.error("[BackofficeEventNotifierRoute][DELETE]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao remover webhook do notificador"], null),
      { status: 500 }
    )
  }
}
