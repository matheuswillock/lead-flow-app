import { NextResponse, type NextRequest } from "next/server"
import { z } from "zod"
import { Output } from "@/lib/output"
import {
  invalidateAccountAccessStatusCache,
  invalidateFeatureAccessCache,
  invalidateProfileBootstrapCache,
  invalidateTeamLeadsCache,
  invalidateTeamMembersCache,
} from "@/lib/cache/invalidation"
import { getBackofficeAccess } from "@/app/api/v1/backoffice/utils/getBackofficeAccess"
import { requireManagerAccess } from "@/app/api/v1/backoffice/utils/requireManagerAccess"
import {
  backofficeMasterTransferUseCase,
  CANDIDATE_NOT_FOUND,
  MASTER_NOT_FOUND,
  type MasterTransferResult,
} from "@/app/api/useCases/backoffice/BackofficeMasterTransferUseCase"
import { rethrowIfPrerenderInterrupted } from "@/lib/http/rethrow-if-prerender-interrupted"

type RouteParams = { params: Promise<{ id: string }> }

const previewSchema = z.object({ newMasterId: z.string().uuid("Membro inválido") })
const transferSchema = previewSchema.extend({
  confirmEmail: z.string().trim().min(1, "Digite o e-mail do novo master"),
})

function errorStatus(output: Output): number {
  const notFound = output.errorMessages.some((message) => message === MASTER_NOT_FOUND || message === CANDIDATE_NOT_FOUND)
  return notFound ? 404 : 400
}

function badRequest(error: z.ZodError) {
  return NextResponse.json(new Output(false, [], error.issues.map((issue) => issue.message), null), { status: 400 })
}

function invalidateTransferCaches(result: MasterTransferResult) {
  for (const teamId of result.teamIds) {
    invalidateTeamMembersCache({ teamId })
    invalidateTeamLeadsCache({ teamId })
  }
  for (const supabaseId of result.supabaseIds) {
    invalidateProfileBootstrapCache({ supabaseId })
  }
  for (const profileId of [result.previousMasterId, result.newMasterId]) {
    invalidateAccountAccessStatusCache({ accountMasterId: profileId })
    invalidateFeatureAccessCache({ profileId, managerId: profileId })
  }
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const access = await getBackofficeAccess(request)
    if (access.error) return NextResponse.json(access.error, { status: access.status })
    const denied = requireManagerAccess(access.access)
    if (denied) return denied

    const parsed = previewSchema.safeParse({ newMasterId: request.nextUrl.searchParams.get("newMasterId") })
    if (!parsed.success) return badRequest(parsed.error)

    const { id } = await params
    const output = await backofficeMasterTransferUseCase.preview({ masterId: id, newMasterId: parsed.data.newMasterId })
    return NextResponse.json(output, { status: output.isValid ? 200 : errorStatus(output) })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficeMasterTransferRoute][GET]", error)
    return NextResponse.json(new Output(false, [], ["Erro interno"], null), { status: 500 })
  }
}

export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const access = await getBackofficeAccess(request)
    if (access.error) return NextResponse.json(access.error, { status: access.status })
    const denied = requireManagerAccess(access.access)
    if (denied) return denied

    const parsed = transferSchema.safeParse(await request.json().catch(() => ({})))
    if (!parsed.success) return badRequest(parsed.error)

    const { id } = await params
    const output = await backofficeMasterTransferUseCase.execute({
      masterId: id,
      newMasterId: parsed.data.newMasterId,
      confirmEmail: parsed.data.confirmEmail,
      actor: { profileId: access.access.profileId, backofficeEmail: access.access.backofficeEmail },
    })
    if (output.isValid && output.result) invalidateTransferCaches(output.result as MasterTransferResult)

    return NextResponse.json(output, { status: output.isValid ? 200 : errorStatus(output) })
  } catch (error) {
    rethrowIfPrerenderInterrupted(error)
    console.error("[BackofficeMasterTransferRoute][POST]", error)
    return NextResponse.json(new Output(false, [], ["Erro interno"], null), { status: 500 })
  }
}
