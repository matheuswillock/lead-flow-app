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

export async function POST(request: NextRequest) {
  try {
    const auth = await getBackofficeAccess(request)
    if (auth.error) {
      return NextResponse.json(auth.error, { status: auth.status })
    }
    if (!auth.access.fullAccess) {
      return NextResponse.json(
        new Output(false, [], ["Apenas administradores com acesso completo podem testar o webhook"], null),
        { status: 403 }
      )
    }

    const body = (await request.json().catch(() => null)) as {
      configId?: unknown
      eventKey?: unknown
      configName?: unknown
      webhookUrl?: unknown
      bodyTemplate?: unknown
      signingSecret?: unknown
    } | null

    const output = await backofficeEventNotifierUseCase.sendTest({
      configId: typeof body?.configId === "string" ? body.configId : undefined,
      eventKey: parseEventKey(body?.eventKey),
      configName: typeof body?.configName === "string" ? body.configName : undefined,
      webhookUrl: typeof body?.webhookUrl === "string" ? body.webhookUrl : undefined,
      bodyTemplate: typeof body?.bodyTemplate === "string" ? body.bodyTemplate : undefined,
      signingSecret: typeof body?.signingSecret === "string" ? body.signingSecret : undefined,
    })

    return NextResponse.json(output, { status: output.isValid ? 200 : 400 })
  } catch (error) {
    console.error("[BackofficeEventNotifierTestRoute][POST]", error)
    return NextResponse.json(
      new Output(false, [], ["Erro ao enviar webhook de teste"], null),
      { status: 500 }
    )
  }
}
