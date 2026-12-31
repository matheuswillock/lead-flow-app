import { NextResponse, type NextRequest, connection } from "next/server";
import { Output } from "@/lib/output"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { requireManagerAccess } from "@/app/api/v1/backoffice/utils/requireManagerAccess"
import { backofficeClientInvoicesUseCase } from "@/app/api/useCases/backoffice/backofficeClientInvoicesComposition"
import { backofficePlatformUsersUseCase } from "@/app/api/useCases/backoffice/BackofficePlatformUsersUseCase"
import { rethrowIfPrerenderInterrupted } from '@/lib/http/rethrow-if-prerender-interrupted';

export async function GET(
  request: NextRequest,
  {
    params,
  }: {
    params: Promise<{ id: string; invoiceId: string }>
  }
) {
  await connection();

  try {
    const result = await getBackofficeAccess(request)
    if (result.error) {
      return NextResponse.json(result.error, { status: result.status })
    }

    const { id, invoiceId } = await params
    const output = await backofficeClientInvoicesUseCase.getById(id, invoiceId)

    return NextResponse.json(output, { status: output.isValid ? 200 : 404 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[BackofficePlatformUserInvoiceByIdRoute][GET]", error)
    return NextResponse.json(new Output(false, [], ["Erro interno"], null), { status: 500 })
  }
}

export async function PATCH(
  request: NextRequest,
  {
    params,
  }: {
    params: Promise<{ id: string; invoiceId: string }>
  }
) {
  try {
    const result = await getBackofficeAccess(request)
    if (result.error) {
      return NextResponse.json(result.error, { status: result.status })
    }

    const denied = requireManagerAccess(result.access)
    if (denied) return denied

    const body = await request.json()
    const value = typeof body?.value === "number" ? body.value : Number(body?.value)
    const dueDate = typeof body?.dueDate === "string" ? body.dueDate.trim() : ""

    if (!Number.isFinite(value) || value <= 0) {
      return NextResponse.json(
        new Output(false, [], ["Informe um valor válido maior que zero"], null),
        { status: 400 }
      )
    }

    if (!dueDate) {
      return NextResponse.json(
        new Output(false, [], ["Informe a data de vencimento"], null),
        { status: 400 }
      )
    }

    const { id, invoiceId } = await params
    const output = await backofficePlatformUsersUseCase.updateMasterUserInvoice(id, invoiceId, { value, dueDate })

    if (output.isValid) {
      return NextResponse.json(output, { status: 200 })
    }

    const notFound = output.errorMessages.some((message) =>
      message.toLowerCase().includes("não encontrada") ||
      message.toLowerCase().includes("não encontrado")
    )

    return NextResponse.json(output, { status: notFound ? 404 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[BackofficePlatformUserInvoiceByIdRoute][PATCH]", error)
    return NextResponse.json(new Output(false, [], ["Erro interno"], null), { status: 500 })
  }
}

export async function DELETE(
  request: NextRequest,
  {
    params,
  }: {
    params: Promise<{ id: string; invoiceId: string }>
  }
) {
  try {
    const result = await getBackofficeAccess(request)
    if (result.error) {
      return NextResponse.json(result.error, { status: result.status })
    }

    const denied = requireManagerAccess(result.access)
    if (denied) return denied

    const { id, invoiceId } = await params
    const actor = {
      profileId: result.access.profileId,
      backofficeUserId: result.access.backofficeUserId,
      backofficeEmail: result.access.backofficeEmail,
    }

    console.info("[BackofficePlatformUserInvoiceByIdRoute][DELETE] Solicitação de remoção de fatura", {
      masterProfileId: id,
      invoiceId,
      actorProfileId: actor.profileId,
      actorBackofficeUserId: actor.backofficeUserId,
      actorEmail: actor.backofficeEmail,
    })

    const output = await backofficePlatformUsersUseCase.deleteMasterUserInvoice(id, invoiceId, actor)

    if (output.isValid) {
      console.info("[BackofficePlatformUserInvoiceByIdRoute][DELETE] Fatura removida com sucesso", {
        masterProfileId: id,
        invoiceId,
        actorProfileId: actor.profileId,
        actorBackofficeUserId: actor.backofficeUserId,
        actorEmail: actor.backofficeEmail,
        result: output.result,
      })
      return NextResponse.json(output, { status: 200 })
    }

    const notFound = output.errorMessages.some(
      (message) =>
        message.toLowerCase().includes("não encontrada") ||
        message.toLowerCase().includes("não encontrado")
    )

    console.info("[BackofficePlatformUserInvoiceByIdRoute][DELETE] Remoção de fatura rejeitada", {
      masterProfileId: id,
      invoiceId,
      actorProfileId: actor.profileId,
      actorBackofficeUserId: actor.backofficeUserId,
      actorEmail: actor.backofficeEmail,
      errorMessages: output.errorMessages,
    })

    return NextResponse.json(output, { status: notFound ? 404 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficePlatformUserInvoiceByIdRoute][DELETE]", error)
    return NextResponse.json(new Output(false, [], ["Erro interno"], null), { status: 500 })
  }
}

export async function POST(
  request: NextRequest,
  {
    params,
  }: {
    params: Promise<{ id: string; invoiceId: string }>
  }
) {
  try {
    const result = await getBackofficeAccess(request)
    if (result.error) {
      return NextResponse.json(result.error, { status: result.status })
    }

    const body = await request.json()
    if (body?.action !== "notify-status-email") {
      return NextResponse.json(
        new Output(false, [], ["Ação inválida"], null),
        { status: 400 }
      )
    }

    const { id, invoiceId } = await params
    const output = await backofficePlatformUsersUseCase.notifyMasterUserInvoiceStatusEmail(id, invoiceId)

    if (output.isValid) {
      return NextResponse.json(output, { status: 200 })
    }

    const notFound = output.errorMessages.some((message) =>
      message.toLowerCase().includes("não encontrada") ||
      message.toLowerCase().includes("não encontrado")
    )

    return NextResponse.json(output, { status: notFound ? 404 : 400 })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error);
    console.error("[BackofficePlatformUserInvoiceByIdRoute][POST]", error)
    return NextResponse.json(new Output(false, [], ["Erro interno"], null), { status: 500 })
  }
}
