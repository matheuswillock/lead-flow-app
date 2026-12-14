import { NextResponse, type NextRequest, connection } from "next/server"
import { Output } from "@/lib/output"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { backofficeEmailDispatchLogsUseCase } from "@/app/api/useCases/backofficeEmailDispatchLogs/BackofficeEmailDispatchLogsUseCase"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

function parseListParam(searchParams: URLSearchParams, key: string): string[] {
  const values = [
    ...searchParams.getAll(key),
    ...(searchParams.get(key)?.split(",") ?? []),
  ]
    .map((value) => value.trim())
    .filter(Boolean)

  return [...new Set(values)]
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  await connection()

  try {
    console.info("[BackofficeClientEmailDispatchesRoute][GET] iniciado")

    const accessResult = await getBackofficeAccess(request)
    if (accessResult.error) {
      return NextResponse.json(accessResult.error, { status: accessResult.status })
    }

    const { id: masterId } = await params
    const searchParams = request.nextUrl.searchParams

    const page = Number.parseInt(searchParams.get("page") ?? "1", 10)
    const pageSize = Number.parseInt(searchParams.get("pageSize") ?? "10", 10)
    const query = searchParams.get("q")?.trim() || undefined
    const memberProfileId = searchParams.get("memberProfileId")?.trim() || undefined
    const statuses = parseListParam(searchParams, "status")
    const providers = parseListParam(searchParams, "provider")
    const categories = parseListParam(searchParams, "category")
    const dateFromRaw = searchParams.get("dateFrom")
    const dateToRaw = searchParams.get("dateTo")
    const dateFrom = dateFromRaw ? new Date(dateFromRaw) : undefined
    const dateTo = dateToRaw ? new Date(dateToRaw) : undefined

    const output = await backofficeEmailDispatchLogsUseCase.listByClientMaster(masterId, {
      page: Number.isFinite(page) ? page : 1,
      pageSize: Number.isFinite(pageSize) ? pageSize : 10,
      filters: {
        query,
        memberProfileId,
        statuses: statuses.length > 0 ? statuses : undefined,
        providers: providers.length > 0 ? providers : undefined,
        categories: categories.length > 0 ? categories : undefined,
        dateFrom,
        dateTo,
      },
    })

    const status = output.isValid
      ? 200
      : output.errorMessages.includes("Cliente não encontrado")
        ? 404
        : 400

    return NextResponse.json(output, { status })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficeClientEmailDispatchesRoute][GET]", error)
    return NextResponse.json(new Output(false, [], ["Erro interno"], null), { status: 500 })
  }
}
